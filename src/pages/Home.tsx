import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { rupiah, supabase } from "../lib/supabase";
import { useConfig } from "../lib/config";

export type Program = { id: string; name: string; level: string; price_idr: number | null };

export default function Home() {
  const cfg = useConfig();
  const [programs, setPrograms] = useState<Program[]>([]);
  useEffect(() => {
    supabase.from("programs").select("id,name,level,price_idr").eq("is_active", true)
      .order("price_idr", { nullsFirst: false }).then(({ data }) => setPrograms(data ?? []));
  }, []);
  return (
    <>
      <h1>{cfg.nama}</h1>
      <p>Bimbingan belajar SD, SMP, SMA, serta persiapan TKA dan UTBK di {cfg.kota}.</p>
      <div className="grid">
        {programs.map((p) => (
          <div className="card" key={p.id}>
            <h3>{p.name}</h3>
            <span>Jenjang {p.level}</span>
            <strong>{p.price_idr == null ? "Harga disesuaikan" : rupiah(p.price_idr) + "/bulan"}</strong>
            {p.price_idr == null
              ? <a className="btn" href={`https://wa.me/${cfg.whatsapp}`}>Tanya via WhatsApp</a>
              : <Link className="btn" to={`/pendaftaran/${p.id}`}>Pilih paket</Link>}
          </div>
        ))}
      </div>
    </>
  );
}
