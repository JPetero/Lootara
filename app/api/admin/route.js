import { read, tx, newId } from "@/lib/db";
import { approve } from "@/lib/orders";

const KEY = process.env.ADMIN_KEY || "lootara-admin";

function authed(req) {
  return req.headers.get("x-admin-key") === KEY;
}

export async function GET(req) {
  if (!authed(req)) return Response.json({ error: "Unauthorized" }, { status: 401 });
  return Response.json(
    read((db) => {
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
          customers: new Set(db.orders.map((o) => o.email)).size,
        },
        stock,
      };
    }),
  );
}

export async function POST(req) {
  if (!authed(req)) return Response.json({ error: "Unauthorized" }, { status: 401 });
  const body = await req.json();
  if (body.action === "approve") return Response.json(await approve(body.id));
  if (body.action === "addCodes") {
    const codes = String(body.codes || "").split(/\r?\n/).map((s) => s.trim()).filter(Boolean);
    tx((db) => {
      for (const code of codes) db.codes.push({ id: newId("code"), sku: body.sku, region: body.region, code, addedAt: new Date().toISOString() });
    });
    return Response.json({ added: codes.length });
  }
  return Response.json({ error: "Unknown action" }, { status: 400 });
}
