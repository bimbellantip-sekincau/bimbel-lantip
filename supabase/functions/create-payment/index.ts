import { createClient } from "npm:@supabase/supabase-js@2";
import { provider } from "../_shared/payment.ts";

const cors = {
  "Access-Control-Allow-Origin": Deno.env.get("ALLOWED_ORIGIN")!, // mis. https://USERNAME.github.io
  "Access-Control-Allow-Headers": "authorization, content-type",
  Vary: "Origin",
};
const reply = (b: unknown, s = 200) =>
  new Response(JSON.stringify(b), { status: s, headers: { ...cors, "Content-Type": "application/json" } });
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: cors });
  if (req.method !== "POST") return reply({ error: "method" }, 405);

  const url = Deno.env.get("SUPABASE_URL")!;
  const asUser = createClient(url, Deno.env.get("SUPABASE_ANON_KEY")!, {
    global: { headers: { Authorization: req.headers.get("Authorization") ?? "" } },
  });
  const { data: { user } } = await asUser.auth.getUser();
  if (!user) return reply({ error: "unauthorized" }, 401);

  const { program_id } = await req.json().catch(() => ({}));
  if (!UUID.test(program_id ?? "")) return reply({ error: "program_id tidak valid" }, 400);

  const db = createClient(url, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);

  // Rate limit: maks. 5 invoice per jam per pengguna
  const since = new Date(Date.now() - 3600_000).toISOString();
  const { count } = await db.from("invoices").select("id", { count: "exact", head: true })
    .eq("student_id", user.id).gte("created_at", since);
  if ((count ?? 0) >= 5) return reply({ error: "terlalu banyak permintaan, coba lagi nanti" }, 429);

  // Harga SELALU dari server
  const { data: prog } = await db.from("programs").select("id,name,price_idr")
    .eq("id", program_id).eq("is_active", true).maybeSingle();
  if (!prog || prog.price_idr == null) return reply({ error: "paket ini tidak bisa dibayar online, hubungi admin" }, 400);

  const due = new Date(Date.now() + 7 * 864e5).toISOString().slice(0, 10);
  const { data: inv, error } = await db.from("invoices")
    .insert({ student_id: user.id, program_id: prog.id, amount_idr: prog.price_idr, due_date: due })
    .select("id").single();
  if (error) return reply({ error: "gagal membuat invoice" }, 500);
  await db.from("enrollments").insert({ student_id: user.id, program_id: prog.id, invoice_id: inv.id });

  const orderId = `LNT-${Date.now()}-${crypto.randomUUID().slice(0, 8)}`;
  try {
    const t = await provider.create({ orderId, amount: prog.price_idr, email: user.email ?? "", itemName: prog.name });
    await db.from("payments").insert({
      invoice_id: inv.id, order_id: orderId, provider: "midtrans", gross_amount: prog.price_idr, snap_token: t.token,
    });
    return reply({ order_id: orderId, token: t.token, redirect_url: t.redirectUrl });
  } catch {
    return reply({ error: "gagal menghubungi penyedia pembayaran" }, 502);
  }
});
