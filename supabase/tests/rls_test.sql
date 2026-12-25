-- Jalankan di SQL editor / psql. Gagal = exception; sukses = tidak ada error. Semua di-rollback.
begin;
insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-00000000000a', 'a@test.id'),
  ('00000000-0000-0000-0000-00000000000b', 'b@test.id');
insert into invoices (student_id, program_id, amount_idr)
  select '00000000-0000-0000-0000-00000000000b', id, price_idr from programs where price_idr is not null limit 1;
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000a"}', true);
do $$ begin
  if (select count(*) from invoices) <> 0 then raise exception 'BOCOR: siswa A membaca invoice siswa B'; end if;
  if (select count(*) from profiles where id = '00000000-0000-0000-0000-00000000000b') <> 0 then raise exception 'BOCOR: siswa A membaca profil B'; end if;
  begin
    update profiles set role = 'admin' where id = auth.uid();
    raise exception 'GAGAL: eskalasi peran lolos';
  exception when others then
    if sqlerrm like 'GAGAL%' then raise; end if;
  end;
end $$;
rollback;
