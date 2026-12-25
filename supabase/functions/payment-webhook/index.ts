import { createClient } from "npm:@supabase/supabase-js@2";
import { provider } from "../_shared/payment.ts";

// verify_jwt = false (lihat supabase/config.toml): keamanan dijamin oleh verifikasi signature.
Deno.serve(async (req) => {
  if (req.method !== "POST") return new Response("method", { status: 405 });
  const body = await req.json().catch(() => null);
  if (!body || typeof body !== "object") return new Response("bad request", { status: 400 });

  const evt = await provider.parseWebhook(body);
  if (!evt) return new Response("invalid signature", { status: 401 });

  const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
  const { error } = await db.rpc("apply_payment_event", {
    p_order: evt.orderId, p_status: evt.status, p_amount: evt.amount, p_raw: body,
  });
  if (error) return new Response(error.message, { status: 400 });
  return new Response("ok"); // aman dipanggil berulang
});
