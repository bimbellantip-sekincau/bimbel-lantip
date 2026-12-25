import { useEffect, useState } from "react";
import { useAuth } from "../auth";
import { supabase } from "../lib/supabase";

type G = { id: string; title: string; score: number; created_at: string; classes: { name: string } | null };

export default function Akademik() {
  const { session } = useAuth();
  const [att, setAtt] = useState<Record<string, number>>({});
  const [grades, setGrades] = useState<G[]>([]);
  useEffect(() => {
    const uid = session!.user.id;
    supabase.from("attendance").select("status").eq("student_id", uid).then(({ data }) => {
      const c: Record<string, number> = {};
      (data ?? []).forEach((r: { status: string }) => { c[r.status] = (c[r.status] ?? 0) + 1; });
      setAtt(c);
    });
    supabase.from("grades").select("id,title,score,created_at,classes(name)").eq("student_id", uid).order("created_at", { ascending: false })
      .then(({ data }) => setGrades((data as unknown as G[]) ?? []));
  }, [session]);
  return (
    <>
      <h1>Absensi dan Nilai</h1>
      <div className="grid">
        {["hadir", "izin", "sakit", "alpa"].map((s) => <div className="card" key={s}><span>{s}</span><strong>{att[s] ?? 0}</strong></div>)}
      </div>
      <h2>Nilai</h2>
      <table>
        <thead><tr><th>Tanggal</th><th>Kelas</th><th>Penilaian</th><th>Nilai</th></tr></thead>
        <tbody>{grades.map((g) => <tr key={g.id}><td>{g.created_at.slice(0, 10)}</td><td>{g.classes?.name}</td><td>{g.title}</td><td>{g.score}</td></tr>)}
          {grades.length === 0 && <tr><td colSpan={4}>Belum ada nilai.</td></tr>}</tbody>
      </table>
    </>
  );
}
