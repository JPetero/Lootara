import { verifyS2T, voucherText } from "@/lib/suppliers";
import { supplierUpdate } from "@/lib/orders";

// Shop2Topup calls this once (no retries, 10 s timeout) when a pending order finishes.
// Register https://YOUR_DOMAIN/api/webhooks/shop2topup in their reseller panel.
export async function POST(req) {
  const raw = await req.text();
  if (!verifyS2T(raw, req.headers.get("x-shop2topup-signature"))) return Response.json({ error: "Bad signature" }, { status: 401 });
  const { event, data } = JSON.parse(raw);
  if (event === "order.completed" || event === "order.refunded") {
    // Respond fast; finishing the order may call the supplier again for remaining units.
    supplierUpdate(data?.order_id, event === "order.completed" ? data?.status || "completed" : "refunded", voucherText(data?.vouchers?.[0])).catch((e) => console.error("[s2t webhook]", e));
  }
  return Response.json({ ok: true });
}
