import { verifySEAGM, seagmCheck } from "@/lib/suppliers";
import { supplierUpdate, awaitingEntry } from "@/lib/orders";

// SEAGM POSTs here when an order finishes. Give them https://YOUR_DOMAIN/api/webhooks/seagm
// as the callback URL. They expect the plain text "success" back.
export async function POST(req) {
  const raw = await req.text();
  let body;
  try { body = raw.trim().startsWith("{") ? JSON.parse(raw) : Object.fromEntries(new URLSearchParams(raw)); } catch { body = {}; }
  if (!verifySEAGM(body)) return new Response("bad signature", { status: 401 });
  const ref = body.mch_order_id;
  const a = ref && (await awaitingEntry(ref));
  if (a) {
    // Callbacks can be lost or arrive early, so confirm with SEAGM before delivering.
    seagmCheck(ref, a.kind)
      .then((r) => r.status !== "pending" && supplierUpdate(ref, r.status, r.code))
      .catch((e) => console.error("[seagm webhook]", e));
  }
  return new Response("success");
}
