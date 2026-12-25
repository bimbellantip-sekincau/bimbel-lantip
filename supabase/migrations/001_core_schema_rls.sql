-- Bimbel Lantip: skema inti + RLS. Tabel lain (classes, materials, quizzes, dst.) menyusul dengan pola yang sama.
create extension if not exists pgcrypto;
create type app_role as enum ('siswa','orang_tua','tutor','admin');
create type pay_status as enum ('pending','paid','expired','failed','refunded');

create function set_updated_at() returns trigger language plpgsql as $$
begin new.updated_at = now(); return new; end $$;

create table profiles (
  id uuid primary key references auth.users on delete cascade,
  full_name text not null default '' check (char_length(full_name) <= 100),
  phone text check (phone ~ '^[0-9+\- ]{8,20}$'),
  role app_role not null default 'siswa',
  parental_consent_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create table guardians_students (
  id uuid primary key default gen_random_uuid(),
  guardian_id uuid not null references profiles on delete cascade,
  student_id uuid not null references profiles on delete cascade,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (guardian_id, student_id)
);
create table programs (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) <= 100),
  level text not null,
  price_idr integer check (price_idr >= 0),            -- NULL = harga disesuaikan (tidak bisa dibayar online)
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create table invoices (
  id uuid primary key default gen_random_uuid(),
  student_id uuid not null references profiles,
  program_id uuid not null references programs,
  amount_idr integer not null check (amount_idr > 0),
  status pay_status not null default 'pending',
  due_date date,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create table enrollments (
  id uuid primary key default gen_random_uuid(),
  student_id uuid not null references profiles,
  program_id uuid not null references programs,
  invoice_id uuid references invoices,
  status text not null default 'pending' check (status in ('pending','active','ended')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create table payments (
  id uuid primary key default gen_random_uuid(),
  invoice_id uuid not null references invoices,
  order_id text not null unique,
  provider text not null,
  gross_amount integer not null check (gross_amount > 0),
  status pay_status not null default 'pending',
  snap_token text,
  raw jsonb,
  paid_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create table audit_logs (
  id uuid primary key default gen_random_uuid(),
  actor uuid default auth.uid(),
  action text not null,
  entity text not null,
  entity_id uuid,
  meta jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index on invoices (student_id);
create index on enrollments (student_id);
create index on payments (invoice_id);
create index on guardians_students (guardian_id);

do $$ declare t text; begin
  foreach t in array array['profiles','guardians_students','programs','invoices','enrollments','payments','audit_logs'] loop
    execute format('create trigger trg_%1$s_upd before update on %1$s for each row execute function set_updated_at()', t);
    execute format('alter table %I enable row level security', t);
  end loop;
end $$;

-- Helper (security definer agar tidak rekursif terhadap RLS)
create function is_admin() returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from profiles where id = auth.uid() and role = 'admin') $$;
create function can_view_student(sid uuid) returns boolean language sql stable security definer set search_path = public as $$
  select sid = auth.uid() or is_admin()
      or exists (select 1 from guardians_students where guardian_id = auth.uid() and student_id = sid) $$;

-- Pendaftar baru SELALU siswa (metadata dari klien diabaikan, kecuali nama)
create function handle_new_user() returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into profiles (id, full_name) values (new.id, left(coalesce(new.raw_user_meta_data->>'full_name', ''), 100));
  return new;
end $$;
create trigger on_auth_user_created after insert on auth.users for each row execute function handle_new_user();

-- Peran hanya bisa diubah admin (atau service role/migrasi, saat auth.uid() null)
create function guard_role() returns trigger language plpgsql as $$
begin
  if new.role is distinct from old.role and auth.uid() is not null and not is_admin() then
    raise exception 'peran hanya dapat diubah admin';
  end if;
  return new;
end $$;
create trigger trg_guard_role before update on profiles for each row execute function guard_role();

-- RLS
create policy profiles_select on profiles for select using (can_view_student(id));
create policy profiles_update_own on profiles for update using (id = auth.uid()) with check (id = auth.uid());
create policy profiles_admin on profiles for all using (is_admin()) with check (is_admin());

create policy gs_select on guardians_students for select using (guardian_id = auth.uid() or student_id = auth.uid() or is_admin());
create policy gs_admin on guardians_students for all using (is_admin()) with check (is_admin());

create policy programs_public on programs for select using (is_active or is_admin());
create policy programs_admin on programs for all using (is_admin()) with check (is_admin());

create policy invoices_select on invoices for select using (can_view_student(student_id));
create policy invoices_admin on invoices for all using (is_admin()) with check (is_admin());

create policy enrollments_select on enrollments for select using (can_view_student(student_id));
create policy enrollments_admin on enrollments for all using (is_admin()) with check (is_admin());

create policy payments_select on payments for select
  using (exists (select 1 from invoices i where i.id = invoice_id and can_view_student(i.student_id)));
create policy payments_admin on payments for all using (is_admin()) with check (is_admin());

create policy audit_admin_select on audit_logs for select using (is_admin());
-- Insert/update/delete invoice, payment, enrollment oleh klien: tidak ada kebijakan = ditolak. Hanya Edge Function (service role).

-- Dipanggil webhook: atomik dan idempoten
create function apply_payment_event(p_order text, p_status pay_status, p_amount int, p_raw jsonb) returns void
language plpgsql security definer set search_path = public as $$
declare pay payments;
begin
  select * into pay from payments where order_id = p_order for update;
  if not found then raise exception 'order tidak dikenal'; end if;
  if pay.gross_amount <> p_amount then raise exception 'nominal tidak cocok'; end if;
  if pay.status = p_status or (pay.status = 'paid' and p_status in ('pending','expired','failed')) then return; end if;
  update payments set status = p_status, raw = p_raw, paid_at = case when p_status = 'paid' then now() else paid_at end where id = pay.id;
  update invoices set status = p_status where id = pay.invoice_id;
  if p_status = 'paid' then update enrollments set status = 'active' where invoice_id = pay.invoice_id; end if;
  insert into audit_logs (actor, action, entity, entity_id, meta)
    values (null, 'payment.' || p_status, 'payments', pay.id, jsonb_build_object('order_id', p_order));
end $$;
revoke all on function apply_payment_event(text, pay_status, int, jsonb) from public, anon, authenticated;
grant execute on function apply_payment_event(text, pay_status, int, jsonb) to service_role;

-- Seed contoh
insert into programs (name, level, price_idr) values
  ('Reguler SD', 'SD', 200000),
  ('Reguler SMP', 'SMP', 240000),
  ('Reguler SMA', 'SMA', 280000),
  ('Privat', 'Semua', null);
