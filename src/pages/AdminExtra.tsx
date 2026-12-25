import { FormEvent, useCallback, useEffect, useState } from "react";
import { rupiah, supabase } from "../lib/supabase";

const asRows = <T,>(d: unknown): T[] => (d as T[] | null) ?? [];
const v = (f: FormData, k: string) => String(f.get(k));
type Opt = { id: string; label: string };
const Sel = ({ name, ph, opts }: { name: string; ph: string; opts: Opt[] }) => (
  <select name={name} required><option value="">{ph}</option>{opts.map((o) => <option key={o.id} value={o.id}>{o.label}</option>)}</select>
);

export function Pendapatan() {
  const [d, setD] = useState<{ bulan: string; total: number }[]>([]);
  useEffect(() => { supabase.rpc("revenue_by_month").then(({ data }) => setD(asRows(data))); }, []);
  const max = Math.max(1, ...d.map((x) => x.total));
  return (
    <>
      <h2>Pendapatan 6 Bulan</h2>
      <svg viewBox="0 0 320 150" width="100%" style={{ maxWidth: 480, background: "#fff", borderRadius: 12 }}>
        {d.map((x, i) => {
          const h = (x.total / max) * 100;
          return (
            <g key={x.bulan}>
              <rect x={15 + i * 50} y={115 - h} width="34" height={h} fill="#1E5BD8" />
              <text x={32 + i * 50} y="132" fontSize="9" textAnchor="middle">{x.bulan.slice(5)}</text>
              <text x={32 + i * 50} y={110 - h} fontSize="8" textAnchor="middle">{Math.round(x.total / 1000)}rb</text>
            </g>
          );
        })}
      </svg>
    </>
  );
}

type U = { id: string; full_name: string; phone: string | null; role: string; created_at: string };
export function Pengguna() {
  const [rows, setRows] = useState<U[]>([]);
  const [q, setQ] = useState("");
  const [msg, setMsg] = useState("");
  const load = useCallback(async () => {
    let r = supabase.from("profiles").select("id,full_name,phone,role,created_at").order("created_at", { ascending: false }).limit(100);
    if (q.trim()) r = r.ilike("full_name", `%${q.trim()}%`);
    const { data } = await r;
    setRows(asRows(data));
  }, [q]);
  useEffect(() => { load(); }, [load]);
  async function ubah(u: U, role: string) {
    if (!confirm(`Ubah peran ${u.full_name} menjadi ${role}?`)) return;
    const { error } = await supabase.rpc("set_user_role", { p_user: u.id, p_role: role });
    setMsg(error ? error.message : "Peran diperbarui."); load();
  }
  return (
    <>
      <input placeholder="Cari nama…" value={q} onChange={(e) => setQ(e.target.value)} /> {msg}
      <table>
        <thead><tr><th>Nama</th><th>WhatsApp</th><th>Daftar</th><th>Peran</th></tr></thead>
        <tbody>{rows.map((u) => (
          <tr key={u.id}>
            <td>{u.full_name}</td><td>{u.phone ?? "-"}</td><td>{u.created_at.slice(0, 10)}</td>
            <td><select value={u.role} onChange={(e) => ubah(u, e.target.value)}>
              {["siswa", "orang_tua", "tutor", "admin"].map((r) => <option key={r}>{r}</option>)}
            </select></td>
          </tr>
        ))}</tbody>
      </table>
    </>
  );
}

export function KelasJadwal() {
  const [programs, setPrograms] = useState<Opt[]>([]);
  const [tutors, setTutors] = useState<Opt[]>([]);
  const [students, setStudents] = useState<Opt[]>([]);
  const [classes, setClasses] = useState<Opt[]>([]);
  const [msg, setMsg] = useState("");
  const load = useCallback(async () => {
    const [p, t, s, c] = await Promise.all([
      supabase.from("programs").select("id,name"),
      supabase.from("profiles").select("id,full_name").eq("role", "tutor"),
      supabase.from("profiles").select("id,full_name").eq("role", "siswa").limit(500),
      supabase.from("classes").select("id,name"),
    ]);
    const m = (d: unknown, k: string): Opt[] => asRows<Record<string, string>>(d).map((r) => ({ id: r.id, label: r[k] }));
    setPrograms(m(p.data, "name")); setTutors(m(t.data, "full_name")); setStudents(m(s.data, "full_name")); setClasses(m(c.data, "name"));
  }, []);
  useEffect(() => { load(); }, [load]);
  async function simpan(e: FormEvent<HTMLFormElement>, table: string, row: (f: FormData) => object) {
    e.preventDefault();
    const form = e.currentTarget;
    const { error } = await supabase.from(table).insert(row(new FormData(form)));
    setMsg(error ? "Gagal: " + error.message : "Tersimpan.");
    if (!error) { form.reset(); load(); }
  }
  return (
    <>
      {msg && <p>{msg}</p>}
      <form onSubmit={(e) => simpan(e, "classes", (f) => ({ program_id: v(f, "program"), name: v(f, "nama").trim(), tutor_id: v(f, "tutor") }))}>
        <h3>Kelas baru</h3>
        <Sel name="program" ph="Pilih paket" opts={programs} />
        <input name="nama" placeholder="Nama kelas" required maxLength={100} />
        <Sel name="tutor" ph="Pilih tutor" opts={tutors} />
        <button className="btn">Simpan kelas</button>
      </form>
      <form onSubmit={(e) => simpan(e, "class_members", (f) => ({ class_id: v(f, "kelas"), student_id: v(f, "siswa") }))}>
        <h3>Tambah siswa ke kelas</h3>
        <Sel name="kelas" ph="Pilih kelas" opts={classes} /><Sel name="siswa" ph="Pilih siswa" opts={students} />
        <button className="btn">Tambahkan</button>
      </form>
      <form onSubmit={(e) => simpan(e, "class_sessions", (f) => ({
        class_id: v(f, "kelas"), starts_at: new Date(v(f, "mulai")).toISOString(), ends_at: new Date(v(f, "selesai")).toISOString(), topic: v(f, "topik").trim() || null,
      }))}>
        <h3>Jadwal baru</h3>
        <Sel name="kelas" ph="Pilih kelas" opts={classes} />
        <input name="mulai" type="datetime-local" required /><input name="selesai" type="datetime-local" required />
        <input name="topik" placeholder="Topik (opsional)" maxLength={200} />
        <button className="btn">Simpan jadwal</button>
      </form>
    </>
  );
}

type T = { id: string; proof_path: string; status: string; invoices: { amount_idr: number; programs: { name: string } | null } | null; profiles: { full_name: string } | null };
export function Transfer() {
  const [rows, setRows] = useState<T[]>([]);
  const load = useCallback(async () => {
    const { data } = await supabase.from("manual_transfers").select("id,proof_path,status,invoices(amount_idr,programs(name)),profiles(full_name)").order("created_at", { ascending: false }).limit(50);
    setRows(asRows(data));
  }, []);
  useEffect(() => { load(); }, [load]);
  async function lihat(path: string) {
    const { data } = await supabase.storage.from("proofs").createSignedUrl(path, 60);
    if (data) window.open(data.signedUrl, "_blank", "noopener");
  }
  async function putuskan(t: T, ok: boolean) {
    if (!confirm(`${ok ? "Setujui" : "Tolak"} transfer ${t.profiles?.full_name}?`)) return;
    const { error } = await supabase.rpc("review_manual_transfer", { p_id: t.id, p_approve: ok });
    if (error) alert(error.message);
    load();
  }
  return (
    <table>
      <thead><tr><th>Siswa</th><th>Paket</th><th>Jumlah</th><th>Status</th><th></th></tr></thead>
      <tbody>{rows.map((t) => (
        <tr key={t.id}>
          <td>{t.profiles?.full_name}</td><td>{t.invoices?.programs?.name}</td><td>{rupiah(t.invoices?.amount_idr ?? 0)}</td><td>{t.status}</td>
          <td>
            <button onClick={() => lihat(t.proof_path)}>Bukti</button>{" "}
            {t.status === "pending" && <><button onClick={() => putuskan(t, true)}>Setujui</button> <button onClick={() => putuskan(t, false)}>Tolak</button></>}
          </td>
        </tr>
      ))}</tbody>
    </table>
  );
}

export function Audit() {
  const [rows, setRows] = useState<{ id: string; created_at: string; action: string; entity: string; actor: string | null; meta: unknown }[]>([]);
  useEffect(() => {
    supabase.from("audit_logs").select("id,created_at,action,entity,actor,meta").order("created_at", { ascending: false }).limit(100)
      .then(({ data }) => setRows(asRows(data)));
  }, []);
  return (
    <table>
      <thead><tr><th>Waktu</th><th>Aksi</th><th>Entitas</th><th>Aktor</th><th>Detail</th></tr></thead>
      <tbody>{rows.map((r) => (
        <tr key={r.id}><td>{new Date(r.created_at).toLocaleString("id-ID")}</td><td>{r.action}</td><td>{r.entity}</td><td>{r.actor?.slice(0, 8) ?? "sistem"}</td><td>{JSON.stringify(r.meta)}</td></tr>
      ))}</tbody>
    </table>
  );
}

type S = { id: string; starts_at: string; topic: string | null; class_id: string; classes: { name: string } | null };
export function Absensi() {
  const [sessions, setSessions] = useState<S[]>([]);
  const [sid, setSid] = useState("");
  const [members, setMembers] = useState<{ student_id: string; profiles: { full_name: string } | null }[]>([]);
  const [st, setSt] = useState<Record<string, string>>({});
  const [msg, setMsg] = useState("");
  useEffect(() => {
    supabase.from("class_sessions").select("id,starts_at,topic,class_id,classes(name)").order("starts_at", { ascending: false }).limit(50)
      .then(({ data }) => setSessions(asRows(data)));
  }, []);
  async function pilih(id: string) {
    setSid(id); setMsg("");
    const s = sessions.find((x) => x.id === id);
    if (!s) { setMembers([]); return; }
    const [m, a] = await Promise.all([
      supabase.from("class_members").select("student_id,profiles(full_name)").eq("class_id", s.class_id),
      supabase.from("attendance").select("student_id,status").eq("session_id", id),
    ]);
    setMembers(asRows(m.data));
    setSt(Object.fromEntries(asRows<{ student_id: string; status: string }>(a.data).map((r) => [r.student_id, r.status])));
  }
  async function simpan() {
    const rows = members.map((m) => ({ session_id: sid, student_id: m.student_id, status: st[m.student_id] ?? "alpa" }));
    const { error } = await supabase.from("attendance").upsert(rows, { onConflict: "session_id,student_id" });
    setMsg(error ? "Gagal menyimpan (hanya tutor kelas ini atau admin yang boleh)." : "Absensi tersimpan.");
  }
  return (
    <>
      <select value={sid} onChange={(e) => pilih(e.target.value)}>
        <option value="">Pilih sesi</option>
        {sessions.map((s) => <option key={s.id} value={s.id}>{s.classes?.name} · {new Date(s.starts_at).toLocaleString("id-ID")}</option>)}
      </select>
      <table><tbody>{members.map((m) => (
        <tr key={m.student_id}><td>{m.profiles?.full_name}</td><td>
          <select value={st[m.student_id] ?? "hadir"} onChange={(e) => setSt({ ...st, [m.student_id]: e.target.value })}>
            {["hadir", "izin", "sakit", "alpa"].map((x) => <option key={x}>{x}</option>)}
          </select></td></tr>
      ))}</tbody></table>
      {members.length > 0 && <button className="btn" onClick={simpan}>Simpan absensi</button>} {msg}
    </>
  );
}

export function Nilai() {
  const [classes, setClasses] = useState<Opt[]>([]);
  const [members, setMembers] = useState<Opt[]>([]);
  const [cid, setCid] = useState("");
  const [msg, setMsg] = useState("");
  useEffect(() => {
    supabase.from("classes").select("id,name").then(({ data }) => setClasses(asRows<{ id: string; name: string }>(data).map((r) => ({ id: r.id, label: r.name }))));
  }, []);
  async function pilih(id: string) {
    setCid(id);
    if (!id) { setMembers([]); return; }
    const { data } = await supabase.from("class_members").select("student_id,profiles(full_name)").eq("class_id", id);
    setMembers(asRows<{ student_id: string; profiles: { full_name: string } | null }>(data).map((r) => ({ id: r.student_id, label: r.profiles?.full_name ?? "-" })));
  }
  async function simpan(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget); const score = Number(v(f, "nilai"));
    if (!(score >= 0 && score <= 100)) { setMsg("Nilai harus 0-100."); return; }
    const { error } = await supabase.from("grades").insert({ class_id: cid, student_id: v(f, "siswa"), title: v(f, "judul").trim(), score });
    setMsg(error ? "Gagal menyimpan (hanya tutor kelas ini atau admin)." : "Nilai tersimpan.");
  }
  return (
    <form onSubmit={simpan}>
      <select value={cid} onChange={(e) => pilih(e.target.value)} required>
        <option value="">Pilih kelas</option>{classes.map((c) => <option key={c.id} value={c.id}>{c.label}</option>)}
      </select>
      <Sel name="siswa" ph="Pilih siswa" opts={members} />
      <input name="judul" placeholder="Judul penilaian (mis. UH Bab 1)" required maxLength={150} />
      <input name="nilai" type="number" min={0} max={100} step={0.1} placeholder="Nilai 0-100" required />
      <button className="btn">Simpan nilai</button>{msg && <p>{msg}</p>}
    </form>
  );
}

type Item = Record<string, string | boolean> & { id: string };
export function Konten({ table, a, b, title }: { table: "faq" | "testimonials"; a: string; b: string; title: string }) {
  const [rows, setRows] = useState<Item[]>([]);
  const load = useCallback(async () => {
    const { data } = await supabase.from(table).select(`id,${a},${b},is_published`).order("created_at", { ascending: false });
    setRows(asRows(data));
  }, [table, a, b]);
  useEffect(() => { load(); }, [load]);
  async function tambah(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget; const f = new FormData(form);
    await supabase.from(table).insert({ [a]: v(f, "a").trim(), [b]: v(f, "b").trim() });
    form.reset(); load();
  }
  return (
    <>
      <h3>{title}</h3>
      <form onSubmit={tambah}>
        <input name="a" placeholder={a} required /><input name="b" placeholder={b} required />
        <button className="btn">Tambah</button>
      </form>
      <table><tbody>{rows.map((r) => (
        <tr key={r.id}>
          <td>{r[a]}</td><td>{r[b]}</td>
          <td>
            <button onClick={async () => { await supabase.from(table).update({ is_published: !r.is_published }).eq("id", r.id); load(); }}>{r.is_published ? "Sembunyikan" : "Tampilkan"}</button>{" "}
            <button onClick={async () => { if (confirm("Hapus entri ini?")) { await supabase.from(table).delete().eq("id", r.id); load(); } }}>Hapus</button>
          </td>
        </tr>
      ))}</tbody></table>
    </>
  );
}
