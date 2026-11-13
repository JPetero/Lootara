import { read, tx, newId } from "@/lib/db";
import crypto from "node:crypto";
import { approve, completeManual, markPaid, rejectPayment } from "@/lib/orders";
import { SUPPLIERS } from "@/lib/suppliers";
import { limited } from "@/lib/ratelimit";

// In live mode a real ADMIN_KEY (16+ chars) is mandatory; the dev default is refused.
const KEY = process.env.ADMIN_KEY || (process.env.PAYMENTS_LIVE ? "" : "ggloot-admin");

function authed(req) {
  if (!KEY || (process.env.PAYMENTS_LIVE && KEY.length < 16)) return false;
  if (limited("admin", req, 60, 60 * 1000)) return false;
  const a = Buffer.from(req.headers.get("x-admin-key") || "");
  const b = Buffer.from(KEY);
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

export async function GET(req) {
  if (!authed(req)) return Response.json({ error: "Unauthorized" }, { status: 401 });
  return Response.json(
    await read((db) => {
      const delivered = db.orders.filter((o) => o.status === "delivered");
      const stock = {};
      for (const c of db.codes) if (!c.orderId) stock[`${c.sku}|${c.region}`] = (stock[`${c.sku}|${c.region}`] || 0) + 1;
      return {
        orders: [...db.orders].reverse().slice(0, 200),
        stats: {
          revenueUsd: Math.round(delivered.reduce((s, o) => s + o.totalUsd, 0) * 100) / 100,
          orders: db.orders.length,
          delivered: delivered.length,
          review: db.orders.filter((o) => o.status === "review").length,
          processing: db.orders.filter((o) => o.status === "processing").length,
          verifying: db.orders.filter((o) => o.status === "verifying").length,
          customers: new Set(db.orders.map((o) => o.email)).size,
        },
        stock,
        promos: db.promos || [],
        paused: db.paused || [],
        routes: db.routes || {},
        suppliers: Object.fromEntries(Object.entries(SUPPLIERS).map(([k, s]) => [k, { label: s.label, configured: s.configured ? s.configured() : true }])),
        pointsOutstanding: Object.values(db.points || {}).reduce((s, n) => s + n, 0),
      };
    }),
  );
}

export async function POST(req) {
  if (!authed(req)) return Response.json({ error: "Unauthorized" }, { status: 401 });
  const body = await req.json();
  if (body.action === "confirmPayment") {
    const o = await read((db) => db.orders.find((x) => x.id === body.id));
    if (o?.status !== "verifying") return Response.json({ error: "Not waiting for payment confirmation" }, { status: 400 });
    return Response.json(await markPaid(o.id, `GCASH-${o.gcashRef}`));
  }
  if (body.action === "rejectPayment") return Response.json(await rejectPayment(body.id, body.reason));
  if (body.action === "approve") return Response.json(await approve(body.id));
  if (body.action === "savePromo") {
    const code = String(body.code || "").trim().toUpperCase().replace(/[^A-Z0-9_-]/g, "");
    const percent = Math.min(50, Math.max(1, Number(body.percent) || 0));
    if (!code) return Response.json({ error: "Enter a code" }, { status: 400 });
    await tx((db) => {
      db.promos ??= [];
      const ex = db.promos.find((p) => p.code === code);
      const data = { code, percent, maxUses: Number(body.maxUses) || 0, minUsd: Number(body.minUsd) || 0, active: body.active !== false };
      if (ex) Object.assign(ex, data);
      else db.promos.push({ ...data, uses: 0, createdAt: new Date().toISOString() });
    });
    return Response.json({ ok: true });
  }
  if (body.action === "completeManual") return Response.json(await completeManual(body.id, body.note));
  if (body.action === "setRoutes") {
    // body.routes: { sku: { supplier, product } }; an empty supplier clears the route
    await tx((db) => {
      db.routes ??= {};
      for (const [sku, r] of Object.entries(body.routes || {})) {
        if (!r?.supplier) delete db.routes[sku];
        else db.routes[sku] = { supplier: String(r.supplier), product: String(r.product || "").trim() };
      }
    });
    return Response.json({ ok: true });
  }
  if (body.action === "testSupplier") {
    const s = SUPPLIERS[body.supplier];
    if (!s?.test) return Response.json({ result: "Nothing to test for this supplier." });
    try { return Response.json({ result: await s.test() }); } catch (e) { return Response.json({ result: `Failed: ${e.message}` }); }
  }
  if (body.action === "setPaused") {
    const slug = String(body.slug || "");
    await tx((db) => {
      const set = new Set(db.paused || []);
      body.paused ? set.add(slug) : set.delete(slug);
      db.paused = [...set];
    });
    return Response.json({ ok: true });
  }
  if (body.action === "addCodes") {
    const codes = String(body.codes || "").split(/\r?\n/).map((s) => s.trim()).filter(Boolean);
    await tx((db) => {
      for (const code of codes) db.codes.push({ id: newId("code"), sku: body.sku, region: body.region, code, addedAt: new Date().toISOString() });
    });
    return Response.json({ added: codes.length });
  }
  return Response.json({ error: "Unknown action" }, { status: 400 });
}
