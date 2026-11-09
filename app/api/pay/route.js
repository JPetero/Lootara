import { getOrder, markPaid } from "@/lib/orders";

// DEMO payment confirmation. In production this is replaced by the provider's
// signed webhook (verify the signature!) — never trust the browser to say "paid".
export async function POST(req) {
  if (process.env.PAYMENTS_LIVE === "1") return Response.json({ error: "Disabled in live mode" }, { status: 403 });
  const { id, token } = await req.json();
  const order = await getOrder(id, token);
  if (!order) return Response.json({ error: "Order not found" }, { status: 404 });
  const updated = await markPaid(id, `sandbox_${Date.now()}`);
  return Response.json({ status: updated.status });
}
