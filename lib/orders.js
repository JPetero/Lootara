import crypto from "node:crypto";
import { tx, read, newId } from "./db";
import { findSku } from "./catalog";
import { convert, CURRENCIES, methodsFor } from "./currency";
import { sendReceipt } from "./email";
import { buyCode, topup } from "./distributors";

/*
 Order lifecycle:
   pending  -> customer is at the payment provider
   paid     -> provider webhook confirmed payment
   delivered-> code assigned / top-up confirmed by distributor
   review   -> risk check flagged it (manual approval in /admin)
   failed   -> payment failed or out of stock (refund)

 Fraud basics for gift cards (the #1 risk in this business):
   - first-time buyers capped per order (RISK_NEW_BUYER_LIMIT_USD)
   - card payments over the cap go to manual review before codes are released
   - top-ups to a player ID are lower risk than codes (codes are resellable)
*/
const RISK_NEW_BUYER_LIMIT_USD = 60;

export function createOrder({ items, email, currency, method, country }) {
  if (!email || !/^\S+@\S+\.\S+$/.test(email)) throw new Error("Enter a valid email for delivery.");
  if (!CURRENCIES[currency]) currency = "USD";
  if (!methodsFor(currency).includes(method)) throw new Error("Pick a payment method.");
  if (!Array.isArray(items) || !items.length) throw new Error("Your cart is empty.");

  const lines = items.map((li) => {
    const found = findSku(li.sku);
    if (!found) throw new Error("A product in your cart is no longer available.");
    const { game, item } = found;
    const qty = Math.max(1, Math.min(10, Number(li.qty) || 1));
    for (const f of game.fields) {
      if (!String(li.fields?.[f.key] || "").trim()) throw new Error(`${game.name}: ${f.label} is required.`);
    }
    return {
      sku: item.sku, game: game.slug, gameName: game.name, label: item.label, delivery: game.delivery,
      region: game.regions.includes(li.region) ? li.region : game.regions[0],
      fields: li.fields || {}, qty, unitUsd: item.price, faceUsd: item.faceUsd,
    };
  });

  const totalUsd = Math.round(lines.reduce((s, l) => s + l.unitUsd * l.qty, 0) * 100) / 100;
  const order = {
    id: newId("ord"),
    token: crypto.randomBytes(12).toString("hex"), // secret for viewing codes without an account
    email: email.toLowerCase().trim(), currency, method, country: country || null,
    totalUsd, totalLocal: convert(totalUsd, currency),
    lines, status: "pending", deliveries: [], createdAt: new Date().toISOString(), log: [],
  };
  tx((db) => db.orders.push(order));
  return order;
}

export function getOrder(id, token) {
  return read((db) => db.orders.find((o) => o.id === id && (token === undefined || o.token === token)));
}

export function ordersByEmail(email) {
  return read((db) => db.orders.filter((o) => o.email === email.toLowerCase().trim()).reverse());
}

// Called by the payment webhook once money is confirmed.
export async function markPaid(id, providerRef) {
  const o = tx((db) => {
    const o = db.orders.find((x) => x.id === id);
    if (!o || o.status !== "pending") return o;
    o.status = "paid";
    o.providerRef = providerRef;
    o.log.push({ at: new Date().toISOString(), msg: `Payment confirmed (${providerRef})` });

    const previous = db.orders.filter((x) => x.email === o.email && x.status === "delivered").length;
    const hasCodes = o.lines.some((l) => l.delivery === "code");
    if (previous === 0 && hasCodes && o.totalUsd > RISK_NEW_BUYER_LIMIT_USD && ["card", "paypal"].includes(o.method)) {
      o.status = "review";
      o.log.push({ at: new Date().toISOString(), msg: "Held for manual review (new buyer, high value codes)" });
      return o;
    }
    return o;
  });
  if (o?.status === "paid") return fulfill(id);
  return o;
}

// Admin "Approve": releases a held order, or retries one whose delivery failed.
export async function approve(id) {
  const o = tx((db) => {
    const o = db.orders.find((x) => x.id === id);
    if (o && o.status === "review") o.status = "paid";
    return o;
  });
  if (o?.status === "paid") return fulfill(id);
  return o;
}

// Delivers every unit of every line. Safe to re-run: units already delivered are skipped,
// so a retry after a supplier error never buys the same code twice.
async function fulfill(id) {
  const o = read((db) => db.orders.find((x) => x.id === id));
  const delivered = [...(o.deliveries || [])];
  const errors = [];

  for (const line of o.lines) {
    const done = delivered.filter((d) => d.lineKey === key(line)).length;
    for (let i = done; i < line.qty; i++) {
      try {
        if (line.delivery === "code") {
          // 1) uploaded stock first, 2) otherwise buy live from the distributor
          const stock = tx((db) => {
            const c = db.codes.find((c) => c.sku === line.sku && c.region === line.region && !c.orderId);
            if (c) c.orderId = o.id;
            return c;
          });
          const code = stock ? stock.code : await buyCode(line, o);
          delivered.push({ lineKey: key(line), sku: line.sku, label: line.label, code, source: stock ? "stock" : "distributor" });
        } else {
          const ref = await topup(line, o);
          delivered.push({ lineKey: key(line), sku: line.sku, label: line.label, topupRef: ref, to: line.fields, source: "distributor" });
        }
      } catch (e) {
        errors.push(e.message);
        break;
      }
    }
  }

  const result = tx((db) => {
    const x = db.orders.find((x) => x.id === id);
    x.deliveries = delivered;
    const now = new Date().toISOString();
    if (errors.length) {
      x.status = "review";
      x.log.push({ at: now, msg: `Delivery problem, needs attention: ${errors.join("; ")}` });
    } else {
      x.status = "delivered";
      x.deliveredAt = now;
      x.log.push({ at: now, msg: "Delivered" });
    }
    return x;
  });
  sendReceipt(result);
  return result;
}

const key = (l) => `${l.sku}|${l.region}|${JSON.stringify(l.fields)}`;
