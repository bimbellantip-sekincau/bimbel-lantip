-- Ringkasan admin + impor kuis massal (JSON). Keduanya memeriksa peran di server.
create function admin_summary() returns jsonb language plpgsql stable security definer set search_path = public as $$
begin
  if not is_admin() then raise exception 'khusus admin'; end if;
  return jsonb_build_object(
    'siswa_aktif', (select count(distinct student_id) from enrollments where status = 'active'),
    'pendapatan_bulan_ini', coalesce((select sum(i.amount_idr) from payments p join invoices i on i.id = p.invoice_id
        where p.status = 'paid' and p.paid_at >= date_trunc('month', now())), 0),
    'menunggak', (select count(*) from invoices where status = 'pending' and due_date < current_date),
    'pendaftar_baru', (select count(*) from profiles where role = 'siswa' and created_at > now() - interval '30 days'));
end $$;

create function import_quiz(p jsonb) returns uuid language plpgsql security definer set search_path = public as $$
declare v_quiz uuid; v_q uuid; item jsonb; n int := 0;
begin
  if not is_staff() then raise exception 'khusus tutor/admin'; end if;
  if jsonb_typeof(p -> 'questions') <> 'array' or jsonb_array_length(p -> 'questions') = 0 then raise exception 'daftar soal kosong'; end if;
  insert into quizzes (program_id, title, duration_minutes, is_published)
    values ((p ->> 'program_id')::uuid, p ->> 'title', (p ->> 'duration_minutes')::int, coalesce((p ->> 'publish')::boolean, false))
    returning id into v_quiz;
  for item in select * from jsonb_array_elements(p -> 'questions') loop
    n := n + 1;
    if jsonb_typeof(item -> 'options') <> 'array' or (item ->> 'correct_index')::int >= jsonb_array_length(item -> 'options') then
      raise exception 'soal nomor % tidak valid', n;
    end if;
    insert into questions (quiz_id, nomor, body, options) values (v_quiz, n, item ->> 'body', item -> 'options') returning id into v_q;
    insert into question_keys (question_id, correct_index, explanation) values (v_q, (item ->> 'correct_index')::int, item ->> 'explanation');
  end loop;
  return v_quiz;
end $$;
revoke all on function admin_summary(), import_quiz(jsonb) from public, anon;
grant execute on function admin_summary(), import_quiz(jsonb) to authenticated;
