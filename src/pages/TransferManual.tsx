import { FormEvent, useEffect, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { useAuth } from "../auth";
import { rupiah, supabase } from "../lib/supabase";
import { useConfig } from "../lib/config";

export default function TransferManual() {
  const { programId } = useParams();
  const { session } = useAuth();
  const cfg = useConfig();
  const nav = useNavigate();
  const [prog, setProg] = useState<{ name: string; price_idr: number | null } | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  useEffect(() => { supabase.from("programs").select("name,price_idr").eq("id", programId).maybeSingle().then(({ data }) => setProg(data)); }, [programId]);

  async function kirim(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const file = new FormData(e.currentTarget).get("bukti") as File;
    if (!["image/jpeg", "image/png", "application/pdf"].includes(file.type) || file.size > 5e6) { setErr("Bukti harus JPG, PNG, atau PDF, maksimal 5 MB."); return; }
    setBusy(true); setErr("");
    const ext = file.type === "application/pdf" ? "pdf" : file.type === "image/png" ? "png" : "jpg";
    const path = `${session!.user.id}/${crypto.randomUUID()}.${ext}`;
    const up = await supabase.storage.from("proofs").upload(path, file, { contentType: file.type });
    if (up.error) { setErr("Gagal mengunggah bukti."); setBusy(false); return; }
    const { error } = await supabase.rpc("submit_manual_transfer", { p_program: programId, p_proof: path });
    if (error) { setErr("Gagal membuat tagihan: " + error.message); setBusy(false); return; }
    nav("/tagihan");
  }

  if (!prog) return <p>Memuat…</p>;
  return (
    <>
      <h1>Transfer Manual: {prog.name}</h1>
      <p>Jumlah: <strong>{prog.price_idr == null ? "-" : rupiah(prog.price_idr)}</strong></p>
      <p>Rekening tujuan: {cfg.rekening || "hubungi admin via WhatsApp untuk nomor rekening"}</p>
      <form onSubmit={kirim}>
        <input name="bukti" type="file" accept="image/jpeg,image/png,application/pdf" required />
        <button className="btn" disabled={busy || prog.price_idr == null}>Kirim bukti transfer</button>
        {err && <p className="err">{err}</p>}
      </form>
      <p>Admin akan memeriksa bukti Anda; status tampil di halaman Tagihan.</p>
    </>
  );
}
