import { useCallback, useEffect, useRef, useState } from "react";
import { useParams } from "react-router-dom";
import { useAuth } from "../auth";
import { supabase } from "../lib/supabase";

type Q = { id: string; nomor: number; body: string; options: string[] };
type Result = { score: number; review: { question_id: string; correct_index: number; explanation: string | null }[] };

export default function Kerjakan() {
  const { quizId } = useParams();
  const { session } = useAuth();
  const [questions, setQuestions] = useState<Q[]>([]);
  const [attempt, setAttempt] = useState("");
  const [endAt, setEndAt] = useState(0);
  const [left, setLeft] = useState(0);
  const [answers, setAnswers] = useState<Record<string, number>>({});
  const [result, setResult] = useState<Result | null>(null);
  const [err, setErr] = useState("");
  const sent = useRef(false);

  useEffect(() => {
    (async () => {
      const { data: quiz } = await supabase.from("quizzes").select("duration_minutes").eq("id", quizId).single();
      if (!quiz) { setErr("Kuis tidak ditemukan."); return; }
      const ms = quiz.duration_minutes * 60000;
      // Lanjutkan percobaan yang masih berjalan (mis. halaman di-refresh), jika belum lewat waktu.
      const { data: open } = await supabase.from("quiz_attempts").select("id,started_at").eq("quiz_id", quizId)
        .eq("student_id", session!.user.id).is("submitted_at", null).order("started_at", { ascending: false }).limit(1);
      let id: string | undefined = open?.[0]?.id;
      let start = open?.[0] ? new Date(open[0].started_at).getTime() : 0;
      if (!id || start + ms < Date.now()) {
        const r = await supabase.rpc("start_attempt", { p_quiz: quizId });
        if (r.error) { setErr("Kuis tidak tersedia untuk Anda."); return; }
        id = r.data as string; start = Date.now();
      }
      const { data: qs } = await supabase.from("questions").select("id,nomor,body,options").eq("quiz_id", quizId).order("nomor");
      setQuestions(qs ?? []); setAttempt(id); setEndAt(start + ms);
    })();
  }, [quizId, session]);

  const submit = useCallback(async () => {
    if (sent.current || !attempt) return;
    sent.current = true;
    const { data, error } = await supabase.rpc("submit_attempt", { p_attempt: attempt, p_answers: answers });
    if (error) { sent.current = false; setErr("Gagal mengumpulkan: " + error.message); } else setResult(data as Result);
  }, [attempt, answers]);

  useEffect(() => {
    if (!endAt || result) return;
    const t = setInterval(() => {
      const s = Math.max(0, Math.round((endAt - Date.now()) / 1000));
      setLeft(s);
      if (s === 0) submit(); // auto-submit saat waktu habis
    }, 1000);
    return () => clearInterval(t);
  }, [endAt, result, submit]);

  if (err && !questions.length) return <p className="err">{err}</p>;
  if (!questions.length) return <p>Memuat soal…</p>;

  if (result) {
    return (
      <>
        <h1>Nilai Anda: {result.score}</h1>
        {questions.map((q) => {
          const k = result.review.find((r) => r.question_id === q.id);
          const mine = answers[q.id];
          return (
            <div className="card" key={q.id} style={{ marginBottom: 12 }}>
              <b>{q.nomor}. {q.body}</b>
              <span>Jawaban Anda: {mine == null ? "(kosong)" : q.options[mine]}</span>
              <span>{k && mine === k.correct_index ? "Benar" : k ? "Jawaban benar: " + q.options[k.correct_index] : ""}</span>
              {k?.explanation && <p>Pembahasan: {k.explanation}</p>}
            </div>
          );
        })}
      </>
    );
  }

  return (
    <>
      <h1>Kuis <small>({Math.floor(left / 60)}:{String(left % 60).padStart(2, "0")})</small></h1>
      {questions.map((q) => (
        <div className="card" key={q.id} style={{ marginBottom: 12 }}>
          <b>{q.nomor}. {q.body}</b>
          {q.options.map((o, i) => (
            <label key={i}>
              <input type="radio" name={q.id} checked={answers[q.id] === i} onChange={() => setAnswers({ ...answers, [q.id]: i })} /> {o}
            </label>
          ))}
        </div>
      ))}
      {err && <p className="err">{err}</p>}
      <button className="btn" onClick={() => { if (confirm("Kumpulkan jawaban sekarang?")) submit(); }}>Kumpulkan</button>
    </>
  );
}
