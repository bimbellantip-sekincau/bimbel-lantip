# Bimbel Lantip - fondasi backend (Supabase)

## Isi
- `supabase/migrations/001_core_schema_rls.sql` - tabel inti, RLS, trigger peran, fungsi `apply_payment_event`, seed paket
- `supabase/tests/rls_test.sql` - bukti siswa A tidak bisa membaca data siswa B dan tidak bisa menaikkan perannya
- `supabase/functions/` - `create-payment`, `payment-webhook`, `_shared/payment.ts` (abstraksi provider, Midtrans)
- `public/config.json` - data bimbel yang mudah diganti

## Setup
1. `supabase link --project-ref <ref>` lalu `supabase db push`
2. Jalankan `supabase/tests/rls_test.sql` di SQL editor (harus tanpa error)
3. Gabungkan `config.toml.snippet` ke `supabase/config.toml`
4. Secrets (JANGAN di repo): `supabase secrets set MIDTRANS_SERVER_KEY=... MIDTRANS_ENV=sandbox ALLOWED_ORIGIN=https://USERNAME.github.io`
5. `supabase functions deploy create-payment` dan `supabase functions deploy payment-webhook`
6. Midtrans dashboard: isi Payment Notification URL `https://<ref>.supabase.co/functions/v1/payment-webhook`
7. Admin pertama: daftar lewat aplikasi, lalu ubah `role` ke `admin` lewat SQL editor

## Front-end (Vite + React + TS, hash routing)
- `npm install`, salin `.env.example` ke `.env`, isi URL dan anon key, lalu `npm run dev`
- GitHub: Settings > Pages > Source = GitHub Actions; tambahkan secrets `VITE_SUPABASE_URL` dan `VITE_SUPABASE_ANON_KEY` (hanya anon key)
- Supabase Auth: Site URL dan Redirect URLs = `https://USERNAME.github.io/REPO/`
- Midtrans: Finish/Unfinish/Error URL = `https://USERNAME.github.io/REPO/#/tagihan`
- Alur: Beranda > Pilih paket > Daftar/Masuk > `/pendaftaran/:id` (data + persetujuan orang tua) > Midtrans > `/tagihan` (tombol Cek status pembayaran)

## Materi dan kuis (migrasi 002)
Kunci jawaban ada di `question_keys` (hanya tutor/admin). Siswa memakai RPC `start_attempt` dan `submit_attempt`: skor dan batas waktu diperiksa di server. Berkas materi ada di bucket privat `materials`, diunduh lewat signed URL.

## Portal siswa dan dashboard admin (migrasi 003)
- Siswa: `/materi` (unduh via signed URL 60 detik), `/kuis` (daftar, riwayat, grafik nilai), `/kuis/:id` (timer, auto-submit, skor, pembahasan)
- Admin/tutor: `/admin`. Admin: ringkasan, keuangan (filter status, ekspor CSV, pengingat WhatsApp), paket harga. Tutor dan admin: unggah materi PDF, impor kuis JSON
- Format impor kuis: `[{"body":"2+2=?","options":["3","4","5"],"correct_index":1,"explanation":"..."}]`
- Pembatasan halaman per peran hanya tampilan; yang menegakkan akses adalah RLS dan RPC

## Akademik, transfer manual, halaman publik (migrasi 004)
- Admin: pengguna dan peran (RPC `set_user_role`, tercatat di log audit), kelas/anggota/jadwal, persetujuan transfer manual, grafik pendapatan, FAQ dan testimoni
- Tutor: absensi dan nilai hanya untuk kelas yang diampunya (RLS `can_teach`); admin untuk semua kelas
- Siswa: `/akademik` (rekap absensi dan nilai), `/transfer/:id` (unggah bukti ke bucket privat `proofs`), kuitansi lewat Cetak > Simpan sebagai PDF
- Publik: jadwal, tutor, FAQ, testimoni, kontak (peta), privasi, syarat; tombol WhatsApp mengambang
- Isi `rekening` di `public/config.json` untuk transfer manual. Akun baru dibuat lewat pendaftaran; admin hanya mengatur peran
- Teks Kebijakan Privasi dan Syarat adalah draf; tinjau dengan ahli hukum sebelum dipakai

## Belum dibuat
Cicilan manual, ekspor/hapus data otomatis, paginasi tabel, pencarian dan filter di semua tabel, impor soal CSV, tabel tutor (bio/foto), pengubahan data siswa oleh admin.
