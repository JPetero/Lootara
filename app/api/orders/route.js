import { ordersByEmail } from "@/lib/orders";

// Order lookup by email. Only returns summaries; codes are shown on the
// tokenized order link that was emailed, so knowing an email isn't enough to steal codes.
export async function GET(req) {
  const email = new URL(req.url).searchParams.get("email") || "";
  const list = (await ordersByEmail(email)).map(({ id, status, totalLocal, currency, createdAt, lines }) => ({
    id, status, totalLocal, currency, createdAt, items: lines.map((l) => `${l.qty}× ${l.label} · ${l.gameName}`),
    again: [...new Map(lines.map((l) => [l.game, { game: l.game, sku: l.sku, name: l.gameName }])).values()],
  }));
  return Response.json(list);
}
