import { useEffect, useState } from "react";

export type Config = { nama: string; kota: string; whatsapp: string; alamat?: string; instagram?: string; rekening?: string };

export function useConfig() {
  const [c, setC] = useState<Config>({ nama: "Bimbel", kota: "", whatsapp: "" });
  useEffect(() => {
    fetch(import.meta.env.BASE_URL + "config.json").then((r) => r.json()).then(setC).catch(() => {});
  }, []);
  return c;
}
