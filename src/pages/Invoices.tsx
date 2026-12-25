import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { useAuth } from "../auth";
import { rupiah, supabase } from "../lib/supabase";

type Row = { id: string; amount_idr: number; status: string; due_date: string | null; programs: { name: string } | null };
const label: Record<string, string> = {
  pending: "Menunggu pembayaran", paid: "Lunas", expired: "Kedaluwarsa", failed: "Gagal", refunded: "Dikembalikan",
};

export default function Invoices() {
  const { session } = useAuth();
  const [rows, setRows] = useState<Row[]>([]);
  const [loading, setLoading] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    const { data } = await supabase.from("invoices").select("id,amount_idr,status,due_date,programs(name)")
      .eq("student_id", session!.user.id).order("created_at", { ascending: false });
    setRows((data as unknown as Row[]) ?? []);
    setLoading(false);
  }, [session]);
  useEffect(() => { load(); }, [load]);

  return (
    <>
      <h1>Tagihan</h1>
      <button className="btn" onClick={load} disabled={loading}>Cek status pembayaran</button>
      <table>
        <thead><tr><th>Paket</th><th>Jumlah</th><th>Jatuh tempo</th><th>Status</th></tr></thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.id}>
              <td>{r.programs?.name}</td><td>{rupiah(r.amount_idr)}</td><td>{r.due_date ?? "-"}</td><td>{label[r.status] ?? r.status}{r.status === "paid" && <> · <Link to={`/kuitansi/${r.id}`}>Kuitansi</Link></>}</td>
            </tr>
          ))}
          {rows.length === 0 && <tr><td colSpan={4}>Belum ada tagihan.</td></tr>}
        </tbody>
      </table>
    </>
  );
}
