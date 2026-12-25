import { createClient } from "@supabase/supabase-js";

// Hanya URL + anon key. PKCE agar link verifikasi email (?code=) tidak bentrok dengan hash routing.
export const supabase = createClient(import.meta.env.VITE_SUPABASE_URL, import.meta.env.VITE_SUPABASE_ANON_KEY, {
  auth: { flowType: "pkce" },
});
export const rupiah = (n: number) => "Rp " + n.toLocaleString("id-ID");
