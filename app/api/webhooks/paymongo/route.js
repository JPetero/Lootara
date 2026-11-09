import { verifyPaymongo } from "@/lib/payments";
import { markPaid } from "@/lib/orders";

export async function POST(req) {
  const raw = await req.text();
  if (!verifyPaymongo(raw, req.headers.get("paymongo-signature"))) {
    return Response.json({ error: "Bad signature" }, { status: 401 });
  }
  const event = JSON.parse(raw).data?.attributes;
  if (event?.type === "checkout_session.payment.paid") {
    const session = event.data;
    const orderId = session.attributes.metadata?.orderId || session.attributes.reference_number;
    if (orderId) await markPaid(orderId, `paymongo_${session.id}`);
  }
  return Response.json({ ok: true }); // always 200 so PayMongo doesn't retry handled events
}
