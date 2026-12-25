import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { useAuth } from "../auth";
import { supabase } from "../lib/supabase";

type Q = { id: string; title: string; duration_minutes: number; programs: { name: string } | null };
type A = { id: string; score: number | null; submitted_at: string; quizzes: { title: string } | null };

export default function Kuis() {
  const { session } = useAuth();
  const [quizzes, setQuizzes] = useState<Q[]>([]);
  const [hist, setHist] = useState<A[]>([]);
  useEffect(() => {
    supabase.from("quizzes").select("id,title,duration_minutes,programs(name)").eq("is_published", true)
      .then(({ data }) => setQuizzes((data as unknown as Q[]) ?? []));
    supabase.from("quiz_attempts").select("id,score,submitted_at,quizzes(title)").eq("student_id", session!.user.id)
      .not("submitted_at", "is", null).order("submitted_at")
      .then(({ data }) => setHist((data as unknown as A[]) ?? []));
  }, [session]);

  const step = hist.length > 1 ? 260 / (hist.length - 1) : 0;
  const pts = hist.map((a, i) => [20 + i * step, 110 - (a.score ?? 0)]);

  return (
    <>
      <h1>Try Out dan Kuis</h1>
      <div className="grid">
        {quizzes.map((q) => (
          <div className="card" key={q.id}>
            <h3>{q.title}</h3><span>{q.programs?.name} · {q.duration_minutes} menit</span>
            <Link className="btn" to={`/kuis/${q.id}`}>Kerjakan</Link>
          </div>
        ))}
      </div>
      {quizzes.length === 0 && <p>Belum ada kuis tersedia.</p>}
      {hist.length > 0 && (
        <>
          <h2>Perkembangan Nilai</h2>
          <svg viewBox="0 0 300 130" width="100%" style={{ maxWidth: 420, background: "#fff", borderRadius: 12 }}>
            <polyline fill="none" stroke="#1E5BD8" strokeWidth="2" points={pts.map((p) => p.join(",")).join(" ")} />
            {pts.map((p, i) => <circle key={i} cx={p[0]} cy={p[1]} r="3" fill="#FFC93C" stroke="#1E5BD8" />)}
          </svg>
          <table>
            <thead><tr><th>Tanggal</th><th>Kuis</th><th>Nilai</th></tr></thead>
            <tbody>{[...hist].reverse().map((a) => (
              <tr key={a.id}><td>{a.submitted_at.slice(0, 10)}</td><td>{a.quizzes?.title}</td><td>{a.score}</td></tr>
            ))}</tbody>
          </table>
        </>
      )}
    </>
  );
}
