import { useEffect, useState } from "react";
import { supabase } from "../lib/supabase";
import { useConfig } from "../lib/config";

const rows = <T,>(d: unknown): T[] => (d as T[] | null) ?? [];
const fmt = (s: string) => new Date(s).toLocaleString("id-ID", { dateStyle: "medium", timeStyle: "short" });

export function Jadwal() {
  const [d, setD] = useState<{ starts_at: string; class_name: string; topic: string | null }[]>([]);
  useEffect(() => { supabase.from("public_schedule").select("*").limit(50).then(({ data }) => setD(rows(data))); }, []);
  return (
    <>
      <h1>Jadwal Kelas</h1>
      <table>
        <thead><tr><th>Waktu</th><th>Kelas</th><th>Topik</th></tr></thead>
        <tbody>{d.map((s, i) => <tr key={i}><td>{fmt(s.starts_at)}</td><td>{s.class_name}</td><td>{s.topic}</td></tr>)}</tbody>
      </table>
      {d.length === 0 && <p>Belum ada jadwal mendatang.</p>}
    </>
  );
}

export function Tutor() {
  const [d, setD] = useState<{ id: string; full_name: string }[]>([]);
  useEffect(() => { supabase.from("public_tutors").select("*").then(({ data }) => setD(rows(data))); }, []);
  return (<><h1>Tutor Kami</h1><div className="grid">{d.map((t) => <div className="card" key={t.id}><h3>{t.full_name}</h3></div>)}</div></>);
}

export function Faq() {
  const [d, setD] = useState<{ id: string; question: string; answer: string }[]>([]);
  useEffect(() => { supabase.from("faq").select("id,question,answer").eq("is_published", true).order("created_at").then(({ data }) => setD(rows(data))); }, []);
  return (<><h1>Pertanyaan Umum</h1>{d.map((f) => <details className="card" key={f.id}><summary>{f.question}</summary><p>{f.answer}</p></details>)}</>);
}

export function Testimoni() {
  const [d, setD] = useState<{ id: string; author: string; body: string }[]>([]);
  useEffect(() => { supabase.from("testimonials").select("id,author,body").eq("is_published", true).order("created_at", { ascending: false }).then(({ data }) => setD(rows(data))); }, []);
  return (<><h1>Testimoni</h1><div className="grid">{d.map((t) => <div className="card" key={t.id}><p>{t.body}</p><b>{t.author}</b></div>)}</div>{d.length === 0 && <p>Belum ada testimoni.</p>}</>);
}

export function Kontak() {
  const c = useConfig();
  return (
    <>
      <h1>Kontak</h1>
      <p>{c.alamat}<br />WhatsApp: <a href={`https://wa.me/${c.whatsapp}`}>{c.whatsapp}</a><br />Instagram: @{c.instagram}</p>
      {c.alamat && <iframe title="Peta lokasi" width="100%" height="320" style={{ border: 0, borderRadius: 12 }} loading="lazy"
        src={`https://www.google.com/maps?q=${encodeURIComponent(c.alamat)}&output=embed`} />}
    </>
  );
}

export function Privasi() {
  return (
    <>
      <h1>Kebijakan Privasi</h1>
      <p>Kami mengumpulkan data seperlunya: nama siswa, email, nomor WhatsApp orang tua/wali, data akademik (absensi, nilai, hasil kuis), dan data tagihan.</p>
      <p>Data dipakai untuk pendaftaran, pembelajaran, dan penagihan, serta hanya dapat diakses admin dan tutor yang berwenang. Data tidak dijual kepada pihak lain.</p>
      <p>Siswa di bawah 18 tahun mendaftar dengan persetujuan orang tua/wali.</p>
      <p>Pembayaran online diproses oleh Midtrans. Kami tidak menyimpan data kartu.</p>
      <p>Sesuai UU No. 27 Tahun 2022 tentang Pelindungan Data Pribadi, Anda berhak mengakses, memperbaiki, meminta salinan, dan meminta penghapusan data. Hubungi admin melalui halaman Kontak.</p>
    </>
  );
}

export function Syarat() {
  return (
    <>
      <h1>Syarat dan Ketentuan</h1>
      <p>Pendaftaran dianggap sah setelah pembayaran paket dikonfirmasi. Biaya paket ditagih per bulan sesuai daftar harga di situs.</p>
      <p>Materi dan kuis hanya untuk siswa terdaftar dan tidak boleh disebarkan.</p>
      <p>Jadwal dapat berubah dengan pemberitahuan. Kebijakan pengembalian dana ditentukan admin; hubungi kami sebelum membayar bila ada pertanyaan.</p>
    </>
  );
}
