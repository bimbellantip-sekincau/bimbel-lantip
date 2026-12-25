import { FormEvent, useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { supabase } from "../lib/supabase";

export default function AuthPage({ mode }: { mode: "masuk" | "daftar" }) {
  const nav = useNavigate();
  const from = (useLocation().state as { from?: string } | null)?.from ?? "/tagihan";
  const [msg, setMsg] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const email = String(f.get("email")).trim();
    const password = String(f.get("password"));
    setBusy(true); setMsg("");
    if (mode === "masuk") {
      const { error } = await supabase.auth.signInWithPassword({ email, password });
      if (error) setMsg("Email atau kata sandi salah, atau email belum diverifikasi.");
      else nav(from, { replace: true });
    } else {
      const { error } = await supabase.auth.signUp({
        email, password,
        options: { data: { full_name: String(f.get("nama")).trim() }, emailRedirectTo: location.origin + import.meta.env.BASE_URL },
      });
      setMsg(error ? error.message : "Pendaftaran berhasil. Cek email Anda untuk verifikasi, lalu masuk.");
    }
    setBusy(false);
  }

  return (
    <>
      <h1>{mode === "masuk" ? "Masuk" : "Daftar Akun"}</h1>
      <form onSubmit={submit}>
        {mode === "daftar" && <input name="nama" placeholder="Nama lengkap siswa" required maxLength={100} />}
        <input name="email" type="email" placeholder="Email" required />
        <input name="password" type="password" placeholder="Kata sandi (min. 8 karakter)" required minLength={8} />
        <button className="btn" disabled={busy}>{mode === "masuk" ? "Masuk" : "Daftar"}</button>
        {msg && <p>{msg}</p>}
      </form>
      <p>
        {mode === "masuk"
          ? <>Belum punya akun? <Link to="/daftar">Daftar</Link></>
          : <>Sudah punya akun? <Link to="/masuk">Masuk</Link></>}
      </p>
    </>
  );
}
