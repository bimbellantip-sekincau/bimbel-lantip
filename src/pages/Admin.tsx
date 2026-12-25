import { FormEvent, useCallback, useEffect, useState } from "react";
import { useAuth } from "../auth";
import { rupiah, supabase } from "../lib/supabase";
import type { Program } from "./Home";
import { Absensi, Audit, KelasJadwal, Konten, Nilai, Pendapatan, Pengguna, Transfer } from "./AdminExtra";

const TABS = [
  ["ringkasan", "Ringkasan", "admin"], ["keuangan", "Keuangan", "admin"], ["paket", "Paket harga", "admin"],
  ["materi", "Unggah materi", "staff"], ["kuis", "Impor kuis", "staff"],
  ["absensi", "Absensi", "staff"], ["nilai", "Input nilai", "staff"],
  ["pengguna", "Pengguna", "admin"], ["kelas", "Kelas dan jadwal", "admin"], ["transfer", "Transfer manual", "admin"],
  ["konten", "FAQ dan testimoni", "admin"], ["audit", "Log audit", "admin"],
] as const;

function usePrograms() {
  const [p, setP] = useState<Program[]>([]);
  useEffect(() => { supabase.from("programs").select("id,name,level,price_idr").order("name").then(({ data }) => setP(data ?? [])); }, []);
  return p;
}
const ProgramSelect = ({ programs }: { programs: Program[] }) => (
  <select name="program" required>{programs.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select>
);

export default function Admin() {
  const { role } = useAuth();
  const tabs = TABS.filter((t) => t[2] === "staff" || role === "admin");
  const [tab, setTab] = useState<string>(tabs[0][0]);
  return (
    <>
      <h1>Dashboard {role === "admin" ? "Admin" : "Tutor"}</h1>
      <div className="tabs">{tabs.map((t) => <button key={t[0]} className={"btn" + (tab === t[0] ? " on" : "")} onClick={() => setTab(t[0])}>{t[1]}</button>)}</div>
      {tab === "ringkasan" && <><Ringkasan /><Pendapatan /></>}
      {tab === "keuangan" && <Keuangan />}
      {tab === "paket" && <Paket />}
      {tab === "materi" && <UnggahMateri />}
      {tab === "kuis" && <ImporKuis />}
      {tab === "absensi" && <Absensi />}
      {tab === "nilai" && <Nilai />}
      {tab === "pengguna" && <Pengguna />}
      {tab === "kelas" && <KelasJadwal />}
      {tab === "transfer" && <Transfer />}
      {tab === "konten" && <><Konten table="faq" a="question" b="answer" title="FAQ" /><Konten table="testimonials" a="author" b="body" title="Testimoni" /></>}
      {tab === "audit" && <Audit />}
    </>
  );
}

function Ringkasan() {
  const [s, setS] = useState<Record<string, number> | null>(null);
  useEffect(() => { supabase.rpc("admin_summary").then(({ data }) => setS(data)); }, []);
  if (!s) return <p>Memuat…</p>;
  const box = (l: string, v: string | number) => <div className="card"><span>{l}</span><strong>{v}</strong></div>;
  return (
    <div className="grid">
      {box("Siswa aktif", s.siswa_aktif)}{box("Pendapatan bulan ini", rupiah(s.pendapatan_bulan_ini))}
      {box("Tagihan menunggak", s.menunggak)}{box("Pendaftar baru (30 hari)", s.pendaftar_baru)}
    </div>
  );
}

type Inv = { id: string; amount_idr: number; status: string; due_date: string | null; created_at: string;
  profiles: { full_name: string; phone: string | null } | null; programs: { name: string } | null };
const wa = (p: string) => { const d = p.replace(/\D/g, ""); return d.startsWith("0") ? "62" + d.slice(1) : d; };

function Keuangan() {
  const [rows, setRows] = useState<Inv[]>([]);
  const [status, setStatus] = useState("");
  useEffect(() => {
    let q = supabase.from("invoices").select("id,amount_idr,status,due_date,created_at,profiles(full_name,phone),programs(name)")
      .order("created_at", { ascending: false }).limit(200);
    if (status) q = q.eq("status", status);
    q.then(({ data }) => setRows((data as unknown as Inv[]) ?? []));
  }, [status]);

  function exportCsv() {
    const esc = (v: unknown) => { const s = String(v ?? ""); return '"' + (/^[=+\-@]/.test(s) ? "'" + s : s).replace(/"/g, '""') + '"'; }; // cegah CSV injection
    const lines = rows.map((r) => [r.created_at.slice(0, 10), r.profiles?.full_name, r.programs?.name, r.amount_idr, r.status, r.due_date].map(esc).join(","));
    const csv = ["Tanggal,Siswa,Paket,Jumlah,Status,Jatuh tempo", ...lines].join("\n");
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([csv], { type: "text/csv" }));
    a.download = "keuangan.csv"; a.click(); URL.revokeObjectURL(a.href);
  }

  return (
    <>
      <select value={status} onChange={(e) => setStatus(e.target.value)}>
        <option value="">Semua status</option>
        {["pending", "paid", "expired", "failed", "refunded"].map((s) => <option key={s}>{s}</option>)}
      </select>{" "}
      <button className="btn" onClick={exportCsv}>Ekspor CSV</button>
      <table>
        <thead><tr><th>Tanggal</th><th>Siswa</th><th>Paket</th><th>Jumlah</th><th>Status</th><th></th></tr></thead>
        <tbody>{rows.map((r) => (
          <tr key={r.id}>
            <td>{r.created_at.slice(0, 10)}</td><td>{r.profiles?.full_name}</td><td>{r.programs?.name}</td>
            <td>{rupiah(r.amount_idr)}</td><td>{r.status}</td>
            <td>{r.status === "pending" && r.profiles?.phone && (
              <a href={`https://wa.me/${wa(r.profiles.phone)}?text=${encodeURIComponent(`Halo, mengingatkan tagihan ${r.programs?.name} sebesar ${rupiah(r.amount_idr)}. Terima kasih.`)}`} target="_blank" rel="noopener noreferrer">Ingatkan</a>
            )}</td>
          </tr>
        ))}</tbody>
      </table>
    </>
  );
}

type Row = Program & { is_active: boolean };
function Paket() {
  const [rows, setRows] = useState<Row[]>([]);
  const load = useCallback(async () => {
    const { data } = await supabase.from("programs").select("id,name,level,price_idr,is_active").order("name");
    setRows(data ?? []);
  }, []);
  useEffect(() => { load(); }, [load]);

  async function tambah(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget; const f = new FormData(form); const h = String(f.get("harga")).trim();
    await supabase.from("programs").insert({ name: String(f.get("nama")).trim(), level: String(f.get("jenjang")).trim(), price_idr: h === "" ? null : Number(h) });
    form.reset(); load();
  }
  async function ubahHarga(r: Row) {
    const v = prompt("Harga baru per bulan (kosongkan = disesuaikan)", String(r.price_idr ?? ""));
    if (v === null) return;
    const n = v.trim() === "" ? null : Number(v);
    if (n !== null && (!Number.isInteger(n) || n < 0)) { alert("Harga tidak valid."); return; }
    await supabase.from("programs").update({ price_idr: n }).eq("id", r.id); load();
  }

  return (
    <>
      <form onSubmit={tambah}>
        <input name="nama" placeholder="Nama paket" required maxLength={100} />
        <input name="jenjang" placeholder="Jenjang (SD/SMP/SMA)" required />
        <input name="harga" type="number" min={0} placeholder="Harga per bulan (kosong = disesuaikan)" />
        <button className="btn">Tambah paket</button>
      </form>
      <table>
        <thead><tr><th>Paket</th><th>Jenjang</th><th>Harga</th><th>Status</th><th></th></tr></thead>
        <tbody>{rows.map((r) => (
          <tr key={r.id}>
            <td>{r.name}</td><td>{r.level}</td><td>{r.price_idr == null ? "Disesuaikan" : rupiah(r.price_idr)}</td>
            <td>{r.is_active ? "Aktif" : "Nonaktif"}</td>
            <td>
              <button onClick={() => ubahHarga(r)}>Ubah harga</button>{" "}
              <button onClick={async () => { await supabase.from("programs").update({ is_active: !r.is_active }).eq("id", r.id); load(); }}>{r.is_active ? "Nonaktifkan" : "Aktifkan"}</button>
            </td>
          </tr>
        ))}</tbody>
      </table>
    </>
  );
}

function UnggahMateri() {
  const programs = usePrograms();
  const [msg, setMsg] = useState("");
  async function upload(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget; const f = new FormData(form);
    const file = f.get("file") as File; const program = String(f.get("program")); const title = String(f.get("title")).trim();
    if (file.type !== "application/pdf" || file.size > 20e6) { setMsg("Hanya PDF, maksimal 20 MB."); return; }
    const path = `${program}/${crypto.randomUUID()}.pdf`;
    const up = await supabase.storage.from("materials").upload(path, file, { contentType: "application/pdf" });
    if (up.error) { setMsg("Gagal mengunggah berkas."); return; }
    const ins = await supabase.from("materials").insert({ program_id: program, title, file_path: path });
    setMsg(ins.error ? "Gagal menyimpan data materi." : "Materi tersimpan."); if (!ins.error) form.reset();
  }
  return (
    <form onSubmit={upload}>
      <ProgramSelect programs={programs} />
      <input name="title" placeholder="Judul materi" required maxLength={150} />
      <input name="file" type="file" accept="application/pdf" required />
      <button className="btn">Unggah</button>{msg && <p>{msg}</p>}
    </form>
  );
}

function ImporKuis() {
  const programs = usePrograms();
  const [msg, setMsg] = useState("");
  async function impor(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    let questions: unknown;
    try { questions = JSON.parse(String(f.get("json"))); } catch { setMsg("Format JSON tidak valid."); return; }
    const { error } = await supabase.rpc("import_quiz", { p: {
      program_id: f.get("program"), title: String(f.get("title")).trim(),
      duration_minutes: Number(f.get("durasi")), publish: f.get("publish") === "on", questions,
    } });
    setMsg(error ? "Gagal impor: " + error.message : "Kuis tersimpan.");
  }
  return (
    <form onSubmit={impor} style={{ maxWidth: 640 }}>
      <ProgramSelect programs={programs} />
      <input name="title" placeholder="Judul kuis" required maxLength={150} />
      <input name="durasi" type="number" min={1} max={300} placeholder="Durasi (menit)" required />
      <textarea name="json" rows={10} required
        placeholder='[{"body":"2+2=?","options":["3","4","5"],"correct_index":1,"explanation":"Penjumlahan dasar."}]' />
      <label><input type="checkbox" name="publish" /> Terbitkan langsung</label>
      <button className="btn">Impor soal</button>{msg && <p>{msg}</p>}
    </form>
  );
}
