-- Kelas, jadwal, absensi, nilai, transfer manual, konten publik, manajemen peran, pendapatan
create table classes (
  id uuid primary key default gen_random_uuid(),
  program_id uuid not null references programs,
  name text not null check (char_length(name) <= 100),
  tutor_id uuid references profiles,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create table class_members (
  id uuid primary key default gen_random_uuid(),
  class_id uuid not null references classes on delete cascade,
  student_id uuid not null references profiles on delete cascade,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
  unique (class_id, student_id)
);
create table class_sessions (
  id uuid primary key default gen_random_uuid(),
  class_id uuid not null references classes on delete cascade,
  starts_at timestamptz not null, ends_at timestamptz not null check (ends_at > starts_at),
  topic text check (char_length(topic) <= 200),
  created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create table attendance (
  id uuid primary key default gen_random_uuid(),
  session_id uuid not null references class_sessions on delete cascade,
  student_id uuid not null references profiles on delete cascade,
  status text not null check (status in ('hadir','izin','sakit','alpa')),
  created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
  unique (session_id, student_id)
);
create table grades (
  id uuid primary key default gen_random_uuid(),
  class_id uuid not null references classes,
  student_id uuid not null references profiles,
  title text not null check (char_length(title) <= 150),
  score numeric(5,1) not null check (score between 0 and 100),
  graded_by uuid default auth.uid(),
  created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create table manual_transfers (
  id uuid primary key default gen_random_uuid(),
  invoice_id uuid not null unique references invoices,
  student_id uuid not null references profiles,
  proof_path text not null,
  status text not null default 'pending' check (status in ('pending','approved','rejected')),
  note text,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create table faq (
  id uuid primary key default gen_random_uuid(),
  question text not null check (char_length(question) <= 300), answer text not null check (char_length(answer) <= 2000),
  is_published boolean not null default true,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create table testimonials (
  id uuid primary key default gen_random_uuid(),
  author text not null check (char_length(author) <= 100), body text not null check (char_length(body) <= 1000),
  is_published boolean not null default true,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create index on class_members (student_id);
create index on class_sessions (class_id, starts_at);
create index on attendance (student_id);
create index on grades (student_id);

do $$ declare t text; begin
  foreach t in array array['classes','class_members','class_sessions','attendance','grades','manual_transfers','faq','testimonials'] loop
    execute format('create trigger trg_%1$s_upd before update on %1$s for each row execute function set_updated_at()', t);
    execute format('alter table %I enable row level security', t);
  end loop;
end $$;

create function can_teach(cid uuid) returns boolean language sql stable security definer set search_path = public as $$
  select is_admin() or exists (select 1 from classes where id = cid and tutor_id = auth.uid()) $$;
create function in_class(cid uuid) returns boolean language sql stable security definer set search_path = public as $$
  select is_staff() or exists (select 1 from class_members where class_id = cid and student_id = auth.uid()) $$;

create policy classes_read on classes for select using (in_class(id));
create policy classes_admin on classes for all using (is_admin()) with check (is_admin());
create policy members_read on class_members for select using (is_staff() or student_id = auth.uid());
create policy members_admin on class_members for all using (is_admin()) with check (is_admin());
create policy sessions_read on class_sessions for select using (in_class(class_id));
create policy sessions_admin on class_sessions for all using (is_admin()) with check (is_admin());
create policy attendance_read on attendance for select using (can_view_student(student_id) or is_staff());
create policy attendance_write on attendance for all
  using (exists (select 1 from class_sessions s where s.id = session_id and can_teach(s.class_id)))
  with check (exists (select 1 from class_sessions s where s.id = session_id and can_teach(s.class_id)));
create policy grades_read on grades for select using (can_view_student(student_id) or can_teach(class_id));
create policy grades_write on grades for all using (can_teach(class_id)) with check (can_teach(class_id));
create policy transfers_read on manual_transfers for select using (student_id = auth.uid() or is_admin());
create policy faq_read on faq for select using (is_published or is_admin());
create policy faq_admin on faq for all using (is_admin()) with check (is_admin());
create policy testi_read on testimonials for select using (is_published or is_admin());
create policy testi_admin on testimonials for all using (is_admin()) with check (is_admin());
-- Tutor boleh membaca nama siswa di kelasnya
create policy profiles_tutor_read on profiles for select using (exists (
  select 1 from class_members m join classes c on c.id = m.class_id where m.student_id = profiles.id and c.tutor_id = auth.uid()));

-- Tampilan publik: hanya kolom yang memang boleh dilihat umum
create view public_schedule as
  select c.name as class_name, s.starts_at, s.ends_at, s.topic from class_sessions s join classes c on c.id = s.class_id
  where s.ends_at > now() order by s.starts_at;
create view public_tutors as select id, full_name from profiles where role = 'tutor';
grant select on public_schedule, public_tutors to anon, authenticated;

-- Peran: hanya admin, tercatat di audit
create function set_user_role(p_user uuid, p_role app_role) returns void language plpgsql security definer set search_path = public as $$
begin
  if not is_admin() then raise exception 'khusus admin'; end if;
  if p_user = auth.uid() then raise exception 'tidak dapat mengubah peran sendiri'; end if;
  update profiles set role = p_role where id = p_user;
  insert into audit_logs (action, entity, entity_id, meta) values ('role.set', 'profiles', p_user, jsonb_build_object('role', p_role));
end $$;

-- Transfer manual: bukti diunggah ke bucket privat 'proofs/<uid>/...', harga selalu dari server
insert into storage.buckets (id, name, public) values ('proofs', 'proofs', false) on conflict do nothing;
create policy proofs_insert on storage.objects for insert with check (bucket_id = 'proofs' and (storage.foldername(name))[1] = auth.uid()::text);
create policy proofs_read on storage.objects for select using (bucket_id = 'proofs' and ((storage.foldername(name))[1] = auth.uid()::text or is_admin()));

create function submit_manual_transfer(p_program uuid, p_proof text) returns uuid language plpgsql security definer set search_path = public as $$
declare prog programs; inv uuid;
begin
  if auth.uid() is null or p_proof not like (auth.uid()::text || '/%') then raise exception 'bukti tidak valid'; end if;
  if (select count(*) from invoices where student_id = auth.uid() and created_at > now() - interval '1 hour') >= 5 then
    raise exception 'terlalu banyak permintaan'; end if;
  select * into prog from programs where id = p_program and is_active and price_idr is not null;
  if not found then raise exception 'paket tidak tersedia'; end if;
  insert into invoices (student_id, program_id, amount_idr, due_date) values (auth.uid(), prog.id, prog.price_idr, current_date + 7) returning id into inv;
  insert into enrollments (student_id, program_id, invoice_id) values (auth.uid(), prog.id, inv);
  insert into manual_transfers (invoice_id, student_id, proof_path) values (inv, auth.uid(), p_proof);
  return inv;
end $$;

create function review_manual_transfer(p_id uuid, p_approve boolean, p_note text default null) returns void language plpgsql security definer set search_path = public as $$
declare t manual_transfers; amt int;
begin
  if not is_admin() then raise exception 'khusus admin'; end if;
  select * into t from manual_transfers where id = p_id and status = 'pending' for update;
  if not found then raise exception 'tidak ditemukan atau sudah diproses'; end if;
  update manual_transfers set status = case when p_approve then 'approved' else 'rejected' end, note = left(p_note, 300) where id = t.id;
  if p_approve then
    select amount_idr into amt from invoices where id = t.invoice_id;
    insert into payments (invoice_id, order_id, provider, gross_amount, status, paid_at) values (t.invoice_id, 'MAN-' || t.id, 'manual', amt, 'paid', now());
    update invoices set status = 'paid' where id = t.invoice_id;
    update enrollments set status = 'active' where invoice_id = t.invoice_id;
  end if;
  insert into audit_logs (action, entity, entity_id, meta)
    values ('transfer.' || case when p_approve then 'approved' else 'rejected' end, 'manual_transfers', t.id, jsonb_build_object('invoice', t.invoice_id));
end $$;

create function revenue_by_month() returns table (bulan text, total bigint) language plpgsql stable security definer set search_path = public as $$
begin
  if not is_admin() then raise exception 'khusus admin'; end if;
  return query select to_char(m, 'YYYY-MM'), coalesce(sum(i.amount_idr), 0)::bigint
    from generate_series(date_trunc('month', now()) - interval '5 months', date_trunc('month', now()), interval '1 month') m
    left join payments p on p.status = 'paid' and date_trunc('month', p.paid_at) = m
    left join invoices i on i.id = p.invoice_id
    group by m order by m;
end $$;
revoke all on function set_user_role(uuid, app_role), submit_manual_transfer(uuid, text), review_manual_transfer(uuid, boolean, text), revenue_by_month() from public, anon;
grant execute on function set_user_role(uuid, app_role), submit_manual_transfer(uuid, text), review_manual_transfer(uuid, boolean, text), revenue_by_month() to authenticated;

insert into faq (question, answer) values
  ('Bagaimana cara mendaftar?', 'Pilih paket di halaman beranda, buat akun, isi data siswa dan persetujuan orang tua/wali, lalu lakukan pembayaran.'),
  ('Metode pembayaran apa yang tersedia?', 'Pembayaran online (QRIS, virtual account, e-wallet) atau transfer manual dengan mengunggah bukti transfer.');
