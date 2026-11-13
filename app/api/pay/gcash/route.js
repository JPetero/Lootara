import { submitGcashRef } from "@/lib/orders";
import { limited } from "@/lib/ratelimit";

// Buyer says "I've paid" and gives the GCash reference number; the owner confirms it in /admin.
export async function POST(req) {
  if (limited("gcash", req, 10, 10 * 60 * 1000)) return Response.json({ error: "Too many tries. Please wait a few minutes." }, { status: 429 });
  try {
    const { id, token, ref } = await req.json();
    const o = await submitGcashRef(id, token, ref);
    return Response.json({ status: o.status });
  } catch (e) {
    return Response.json({ error: e.message }, { status: 400 });
  }
}
