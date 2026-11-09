import { sendLoginCode, verifyLoginCode } from "@/lib/rewards";
import { read, tx } from "@/lib/db";
import { findPromo, promoDiscount } from "@/lib/rewards";

// Simple per-IP rate limit for code emails (in memory; fine for one server)
const hits = new Map();
function limited(ip) {
  const now = Date.now();
  const list = (hits.get(ip) || []).filter((t) => now - t < 10 * 60 * 1000);
  list.push(now);
  hits.set(ip, list);
  return list.length > 5;
}

export async function POST(req) {
  try {
    const b = await req.json();
    if (b.action === "sendCode") {
      const ip = req.headers.get("x-forwarded-for")?.split(",")[0] || "local";
      if (limited(ip)) return Response.json({ error: "Too many requests. Try again in a few minutes." }, { status: 429 });
      await sendLoginCode(b.email);
      return Response.json({ ok: true });
    }
    if (b.action === "verify") return Response.json(await verifyLoginCode(b.email, b.code));
    if (b.action === "promo") {
      const sub = Number(b.subtotalUsd) || 0;
      const p = await read((db) => findPromo(db, b.code, sub));
      return Response.json({ code: p.code, percent: p.percent, discountUsd: promoDiscount(p, sub) });
    }
    return Response.json({ error: "Unknown action" }, { status: 400 });
  } catch (e) {
    return Response.json({ error: e.message }, { status: 400 });
  }
}
