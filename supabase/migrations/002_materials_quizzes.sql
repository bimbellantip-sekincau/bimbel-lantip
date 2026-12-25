-- Materi + kuis. Kunci jawaban di tabel terpisah (tidak terbaca siswa); penilaian lewat RPC di server.
create function is_staff() returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from profiles where id = auth.uid() and role in ('tutor','admin')) $$;
create function has_active_enrollment(pid uuid) returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from enrollments where student_id = auth.uid() and program_id = pid and status = 'active') $$;

create table materials (
  id uuid primary key default gen_random_uuid(),
  program_id uuid not null references programs,
  title text not null check (char_length(title) <= 150),
  file_path text not null unique,                       -- path di bucket 'materials'
  is_published boolean not null default true,
  uploaded_by uuid default auth.uid() references profiles,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create table quizzes (
  id uuid primary key default gen_random_uuid(),
  program_id uuid not null references programs,
  title text not null check (char_length(title) <= 150),
  duration_minutes int not null check (duration_minutes between 1 and 300),
  is_published boolean not null default false,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create table questions (
  id uuid primary key default gen_random_uuid(),
  quiz_id uuid not null references quizzes on delete cascade,
  nomor int not null,
  body text not null,
  options jsonb not null check (jsonb_typeof(options) = 'array'),
  created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
  unique (quiz_id, nomor)
);
create table question_keys (
  question_id uuid primary key references questions on delete cascade,
  correct_index int not null check (correct_index >= 0),
  explanation text,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create table quiz_attempts (
  id uuid primary key default gen_random_uuid(),
  quiz_id uuid not null references quizzes,
  student_id uuid not null references profiles,
  started_at timestamptz not null default now(),
  submitted_at timestamptz,
  score numeric(5,1),
  answers jsonb,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create index on materials (program_id);
create index on quizzes (program_id);
create index on quiz_attempts (student_id, quiz_id);

do $$ declare t text; begin
  foreach t in array array['materials','quizzes','questions','question_keys','quiz_attempts'] loop
    execute format('create trigger trg_%1$s_upd before update on %1$s for each row execute function set_updated_at()', t);
    execute format('alter table %I enable row level security', t);
  end loop;
end $$;

create policy materials_read on materials for select using (is_staff() or (is_published and has_active_enrollment(program_id)));
create policy materials_staff on materials for all using (is_staff()) with check (is_staff());
create policy quizzes_read on quizzes for select using (is_staff() or (is_published and has_active_enrollment(program_id)));
create policy quizzes_staff on quizzes for all using (is_staff()) with check (is_staff());
create policy questions_read on questions for select using (exists (
  select 1 from quizzes q where q.id = quiz_id and (is_staff() or (q.is_published and has_active_enrollment(q.program_id)))));
create policy questions_staff on questions for all using (is_staff()) with check (is_staff());
create policy keys_staff on question_keys for all using (is_staff()) with check (is_staff());   -- siswa: tanpa akses
create policy attempts_select on quiz_attempts for select using (can_view_student(student_id) or is_staff());
-- Insert/update attempt hanya lewat RPC di bawah.

create function start_attempt(p_quiz uuid) returns uuid language plpgsql security definer set search_path = public as $$
declare q quizzes; aid uuid;
begin
  select * into q from quizzes where id = p_quiz and is_published;
  if not found or not has_active_enrollment(q.program_id) then raise exception 'kuis tidak tersedia'; end if;
  insert into quiz_attempts (quiz_id, student_id) values (p_quiz, auth.uid()) returning id into aid;
  return aid;
end $$;

create function submit_attempt(p_attempt uuid, p_answers jsonb) returns jsonb language plpgsql security definer set search_path = public as $$
declare a quiz_attempts; q quizzes; total int; benar int; review jsonb; sc numeric;
begin
  select * into a from quiz_attempts where id = p_attempt and student_id = auth.uid() for update;
  if not found then raise exception 'percobaan tidak ditemukan'; end if;
  if a.submitted_at is not null then raise exception 'sudah dikumpulkan'; end if;
  select * into q from quizzes where id = a.quiz_id;
  if now() > a.started_at + make_interval(mins => q.duration_minutes) + interval '1 minute' then raise exception 'waktu habis'; end if;
  select count(*), count(*) filter (where p_answers -> qs.id::text = to_jsonb(k.correct_index)),
         jsonb_agg(jsonb_build_object('question_id', qs.id, 'correct_index', k.correct_index, 'explanation', k.explanation) order by qs.nomor)
    into total, benar, review
    from questions qs join question_keys k on k.question_id = qs.id where qs.quiz_id = a.quiz_id;
  sc := case when total = 0 then 0 else round(100.0 * benar / total, 1) end;
  update quiz_attempts set answers = p_answers, submitted_at = now(), score = sc where id = a.id;
  return jsonb_build_object('score', sc, 'review', coalesce(review, '[]'::jsonb));
end $$;
revoke all on function start_attempt(uuid), submit_attempt(uuid, jsonb) from public, anon;
grant execute on function start_attempt(uuid), submit_attempt(uuid, jsonb) to authenticated;

-- Berkas materi: bucket privat, diunduh lewat signed URL berumur pendek
insert into storage.buckets (id, name, public) values ('materials', 'materials', false) on conflict do nothing;
create policy materials_obj_read on storage.objects for select using (bucket_id = 'materials' and (is_staff() or exists (
  select 1 from materials m where m.file_path = objects.name and m.is_published and has_active_enrollment(m.program_id))));
create policy materials_obj_staff on storage.objects for all using (bucket_id = 'materials' and is_staff()) with check (bucket_id = 'materials' and is_staff());
