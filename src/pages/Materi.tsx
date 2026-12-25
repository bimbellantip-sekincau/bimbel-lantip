import { useEffect, useState } from "react";
import { supabase } from "../lib/supabase";

type M = { id: string; title: string; file_path: string; programs: { name: string } | null };

export default function Materi() {
  const [rows, setRows] = useState<M[]>([]);
  useEffect(() => {
    supabase.from("materials").select("id,title,file_path,programs(name)").eq("is_published", true)
      .order("created_at", { ascending: false }).then(({ data }) => setRows((data as unknown as M[]) ?? []));
  }, []);

  async function unduh(path: string) {
    const { data, error } = await supabase.storage.from("materials").createSignedUrl(path, 60); // berlaku 60 detik
    if (error || !data) { alert("Gagal membuat tautan unduhan."); return; }
    window.open(data.signedUrl, "_blank", "noopener");
  }

  return (
    <>
      <h1>Materi Belajar</h1>
      <div className="grid">
        {rows.map((m) => (
          <div className="card" key={m.id}>
            <h3>{m.title}</h3><span>{m.programs?.name}</span>
            <button className="btn" onClick={() => unduh(m.file_path)}>Unduh</button>
          </div>
        ))}
      </div>
      {rows.length === 0 && <p>Belum ada materi untuk paket Anda. Materi muncul setelah pembayaran lunas.</p>}
    </>
  );
}
