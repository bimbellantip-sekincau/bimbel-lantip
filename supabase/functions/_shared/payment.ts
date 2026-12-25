export type PayStatus = "pending" | "paid" | "expired" | "failed" | "refunded";

// Abstraksi penyedia pembayaran. Untuk Xendit: implementasikan interface ini, lalu ganti `provider` di bawah.
export interface PaymentProvider {
  create(o: { orderId: string; amount: number; email: string; itemName: string }): Promise<{ token: string; redirectUrl: string }>;
  /** null = signature tidak valid */
  parseWebhook(body: Record<string, string>): Promise<{ orderId: string; status: PayStatus; amount: number } | null>;
}

const sandbox = Deno.env.get("MIDTRANS_ENV") !== "production";
const serverKey = () => Deno.env.get("MIDTRANS_SERVER_KEY")!;
const sha512 = async (s: string) =>
  [...new Uint8Array(await crypto.subtle.digest("SHA-512", new TextEncoder().encode(s)))]
    .map((b) => b.toString(16).padStart(2, "0")).join("");

export const midtrans: PaymentProvider = {
  async create(o) {
    const res = await fetch(`https://app${sandbox ? ".sandbox" : ""}.midtrans.com/snap/v1/transactions`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: "Basic " + btoa(serverKey() + ":") },
      body: JSON.stringify({
        transaction_details: { order_id: o.orderId, gross_amount: o.amount },
        customer_details: { email: o.email },
        item_details: [{ id: "paket", price: o.amount, quantity: 1, name: o.itemName.slice(0, 50) }],
      }),
    });
    if (!res.ok) throw new Error("midtrans " + res.status);
    const d = await res.json();
    return { token: d.token, redirectUrl: d.redirect_url };
  },
  async parseWebhook(b) {
    const sig = await sha512(`${b.order_id}${b.status_code}${b.gross_amount}${serverKey()}`);
    if (sig !== b.signature_key) return null;
    const t = b.transaction_status;
    const status: PayStatus =
      t === "settlement" || (t === "capture" && b.fraud_status === "accept") ? "paid"
      : t === "expire" ? "expired"
      : ["cancel", "deny", "failure"].includes(t) ? "failed"
      : ["refund", "partial_refund", "chargeback"].includes(t) ? "refunded"
      : "pending";
    return { orderId: b.order_id, status, amount: Math.round(Number(b.gross_amount)) };
  },
};

export const provider: PaymentProvider = midtrans;
