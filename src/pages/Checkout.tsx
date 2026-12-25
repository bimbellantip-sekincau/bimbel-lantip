import { FormEvent, useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { useAuth } from "../auth";
import { rupiah, supabase } from "../lib/supabase";
import type { Program } from "./Home";

export default function Checkout() {
  const { programId } = useParams();
  const { session } = useAuth();
  const [program, setProgram] = useState<Program | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");

  useEffect(() => {
    supabase.from("programs").select("id,name,level,price_idr").eq("id", programId).maybeSingle()
      .then(({ data }) => setProgram(data));
  }, [programId]);

  async function pay(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    setBusy(true); setErr("");
    const { error: e1 } = await supabase.from("profiles").update({
      full_name: String(f.get("nama")).trim(),
      phone: String(f.get("hp")).trim(),
      parental_consent_at: new Date().toISOString(),
    }).eq("id", session!.user.id);
    if (e1) { setErr("Data tidak valid. Periksa nama dan nomor WhatsApp."); setBusy(false); return; }

    // Harga dihitung ulang di server; yang dikirim hanya id paket.
    const { data, error } = await supabase.functions.invoke("create-payment", { body: { program_id: programId } });
    if (error || !data?.redirect_url) { setErr("Gagal membuat pembayaran. Coba lagi beberapa saat."); setBusy(false); return; }
    window.location.href = data.redirect_url;
  }

  if (!program) return <p>Memuat paket…</p>;
  return (
    <>
      <h1>Pendaftaran: {program.name}</h1>
      <p>{program.price_idr == null ? "Harga disesuaikan, silakan hubungi admin." : rupiah(program.price_idr) + " per bulan"}</p>
      <form onSubmit={pay}>
        <input name="nama" placeholder="Nama lengkap siswa" required maxLength={100} />
        <input name="hp" placeholder="No. WhatsApp orang tua/wali" required pattern="[0-9+\- ]{8,20}" />
        <label>
          <input type="checkbox" required /> Saya orang tua/wali siswa, atau siswa sudah mendapat izin orang tua/wali,
          dan saya menyetujui pengolahan data pribadi untuk keperluan pendaftaran.
        </label>
        <button className="btn" disabled={busy || program.price_idr == null}>Buat tagihan dan bayar</button>
        {err && <p className="err">{err}</p>}
      </form>
      <p>Atau <Link to={`/transfer/${programId}`}>bayar via transfer manual</Link>.</p>
    </>
  );
}
