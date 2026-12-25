import { useEffect, useState } from "react";
import { useParams } from "react-router-dom";
import { rupiah, supabase } from "../lib/supabase";
import { useConfig } from "../lib/config";

type K = { id: string; amount_idr: number; status: string; programs: { name: string } | null; profiles: { full_name: string } | null; payments: { order_id: string; paid_at: string | null; status: string }[] };

export default function Kuitansi() {
  const { invoiceId } = useParams();
  const cfg = useConfig();
  const [k, setK] = useState<K | null | undefined>(undefined);
  useEffect(() => {
    supabase.from("invoices").select("id,amount_idr,status,programs(name),profiles(full_name),payments(order_id,paid_at,status)").eq("id", invoiceId).maybeSingle()
      .then(({ data }) => setK(data as unknown as K | null));
  }, [invoiceId]);
  if (k === undefined) return <p>Memuat…</p>;
  const pay = k?.payments.find((p) => p.status === "paid");
  if (!k || !pay) return <p>Kuitansi hanya tersedia untuk tagihan yang sudah lunas.</p>;
  return (
    <div className="card" style={{ maxWidth: 520 }}>
      <h2>Kuitansi Pembayaran</h2>
      <p><b>{cfg.nama}</b><br />{cfg.alamat}</p>
      <p>No. transaksi: {pay.order_id}<br />Tanggal bayar: {pay.paid_at?.slice(0, 10)}</p>
      <p>Telah diterima dari: <b>{k.profiles?.full_name}</b><br />Untuk: {k.programs?.name}</p>
      <p style={{ fontSize: 22 }}><b>{rupiah(k.amount_idr)}</b></p>
      <button className="btn noprint" onClick={() => window.print()}>Cetak / Simpan sebagai PDF</button>
    </div>
  );
}
