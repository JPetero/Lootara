import crypto from "node:crypto";
import { tx, read, newId } from "./db";
import { findSku } from "./catalog";
import { pausedSet } from "./availability";
import { convert, CURRENCIES, methodsFor } from "./currency";
import { sendReceipt, notifyOwner } from "./email";
import { buyCode, topup, ManualDelivery } from "./distributors";
import { SupplierPending } from "./suppliers";
import { verifyToken, addPoints, pointsFor, findPromo, promoDiscount, MAX_POINTS_SHARE } from "./rewards";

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

export async function createOrder({ items, email, currency, method, country, promo, pointsToken, usePoints }) {
  if (!email || !/^\S+@\S+\.\S+$/.test(email)) throw new Error("Enter a valid email for delivery.");
  if (!CURRENCIES[currency]) currency = "USD";
  if (!methodsFor(currency).includes(method)) throw new Error("Pick a payment method.");
  if (!Array.isArray(items) || !items.length) throw new Error("Your cart is empty.");

  const paused = await pausedSet();
  const lines = items.map((li) => {
    const found = findSku(li.sku);
    if (!found) throw new Error("A product in your cart is no longer available.");
    const { game, item } = found;
    if (paused.has(game.slug)) throw new Error(`${game.name} is temporarily unavailable. Please remove it from your cart.`);
    const qty = Math.max(1, Math.min(10, Number(li.qty) || 1));
    for (const f of game.fields) {
      if (!String(li.fields?.[f.key] || "").trim()) throw new Error(`${game.name}: ${f.label} is required.`);
      if (f.pattern && !new RegExp(f.pattern).test(String(li.fields[f.key]).trim())) throw new Error(`${game.name}: check your ${f.label}.`);
    }
    return {
      sku: item.sku, game: game.slug, gameName: game.name, label: item.label, delivery: game.delivery,
      region: game.regions.includes(li.region) ? li.region : game.regions[0],
      fields: li.fields || {}, qty, unitUsd: item.price, faceUsd: item.faceUsd,
    };
  });

  const subtotalUsd = round2(lines.reduce((s, l) => s + l.unitUsd * l.qty, 0));
  email = email.toLowerCase().trim();
  if (usePoints && !verifyToken(pointsToken, email)) throw new Error("Please verify your email again to use Loot Points.");

  return tx((db) => {
    expireStale(db);
    let promoUsd = 0, promoCode = null;
    if (promo) {
      const p = findPromo(db, promo, subtotalUsd);
      promoUsd = promoDiscount(p, subtotalUsd);
      promoCode = p.code;
      p.uses = (p.uses || 0) + 1;
    }
    let pointsUsed = 0;
    if (usePoints) {
      const cap = Math.floor((subtotalUsd - promoUsd) * MAX_POINTS_SHARE * 100);
      pointsUsed = Math.min(db.points?.[email] || 0, cap);
      addPoints(db, email, -pointsUsed); // reserved; returned if the order is never paid
    }
    const totalUsd = round2(subtotalUsd - promoUsd - pointsUsed / 100);
    const order = {
      id: newId("ord"),
      token: crypto.randomBytes(12).toString("hex"), // secret for viewing codes without an account
      email, currency, method, country: country || null,
      subtotalUsd, promoCode, promoUsd, pointsUsed,
      totalUsd, totalLocal: convert(totalUsd, currency),
      lines, status: "pending", deliveries: [], createdAt: new Date().toISOString(), log: [],
    };
    db.orders.push(order);
    return order;
  });
}

const round2 = (n) => Math.round(n * 100) / 100;

// Gives back the points and promo use an unpaid order had reserved.
function release(db, o) {
  if (o.pointsUsed) addPoints(db, o.email, o.pointsUsed);
  const p = o.promoCode && (db.promos || []).find((x) => x.code === o.promoCode);
  if (p) p.uses = Math.max(0, (p.uses || 1) - 1);
}

// Orders left unpaid for 2 hours expire and give back reserved points and promo uses.
function expireStale(db) {
  const cutoff = Date.now() - 2 * 60 * 60 * 1000;
  for (const o of db.orders) {
    if (o.status === "pending" && Date.parse(o.createdAt) < cutoff) {
      o.status = "expired";
      release(db, o);
    }
  }
}

// Manual GCash: the buyer submits the reference number from their GCash receipt.
export async function submitGcashRef(id, token, ref) {
  const clean = String(ref || "").replace(/\D/g, "");
  if (!/^\d{10,16}$/.test(clean)) throw new Error("Enter the reference number from your GCash receipt (usually 13 digits).");
  const o = await tx((db) => {
    const o = db.orders.find((x) => x.id === id && x.token === token);
    if (!o) throw new Error("Order not found.");
    if (o.status === "verifying" && o.gcashRef === clean) return o;
    if (o.status !== "pending") throw new Error("This order is no longer waiting for payment.");
    if (db.orders.some((x) => x.gcashRef === clean && x.id !== id && x.status !== "failed")) throw new Error("That reference number was already used for another order.");
    o.status = "verifying";
    o.gcashRef = clean;
    o.log.push({ at: new Date().toISOString(), msg: `Buyer sent GCash ref ${clean}; waiting for you to confirm` });
    return o;
  });
  notifyOwner(o);
  return o;
}

// Admin: the GCash payment never arrived (or the amount was wrong).
export async function rejectPayment(id, reason) {
  return tx((db) => {
    const o = db.orders.find((x) => x.id === id);
    if (!o || o.status !== "verifying") return o;
    o.status = "failed";
    o.failReason = String(reason || "We couldn't find your GCash payment.").slice(0, 200);
    o.log.push({ at: new Date().toISOString(), msg: `Payment rejected: ${o.failReason}` });
    release(db, o);
    return o;
  });
}

export async function getOrder(id, token) {
  return read((db) => db.orders.find((o) => o.id === id && (token === undefined || o.token === token)));
}

export async function ordersByEmail(email) {
  return read((db) => db.orders.filter((o) => o.email === email.toLowerCase().trim()).reverse());
}

// Called by the payment webhook once money is confirmed.
export async function markPaid(id, providerRef) {
  const o = await tx((db) => {
    const o = db.orders.find((x) => x.id === id);
    if (!o || !["pending", "verifying"].includes(o.status)) return o;
    o.status = "paid";
    o.providerRef = providerRef;
    o.log.push({ at: new Date().toISOString(), msg: `Payment confirmed (${providerRef})` });

    const previous = db.orders.filter((x) => x.email === o.email && x.status === "delivered").length;
    const hasCodes = o.lines.some((l) => l.delivery === "code");
    if (previous === 0 && hasCodes && o.totalUsd > RISK_NEW_BUYER_LIMIT_USD && ["card", "paypal"].includes(o.method)) {
      o.status = "review";
      o.log.push({ at: new Date().toISOString(), msg: "Held for manual review (new buyer, high value codes)" });
      notifyOwner(o);
      return o;
    }
    return o;
  });
  if (o?.status === "paid") return fulfill(id);
  return o;
}

// Admin "Approve": releases a held order, or retries one whose delivery failed.
export async function approve(id) {
  const o = await tx((db) => {
    const o = db.orders.find((x) => x.id === id);
    if (o && (o.status === "review" || o.status === "processing")) o.status = "paid";
    return o;
  });
  if (o?.status === "paid") return fulfill(id);
  return o;
}

// Delivers every unit of every line. Safe to re-run: units already delivered are skipped,
// so a retry after a supplier error never buys the same code twice.
async function fulfill(id) {
  const [o, routes] = await read((db) => [db.orders.find((x) => x.id === id), db.routes || {}]);
  const delivered = [...(o.deliveries || [])];
  const errors = [];
  const manual = [];
  const awaiting = [];

  for (const line of o.lines) {
    const done = delivered.filter((d) => d.lineKey === key(line)).length;
    for (let i = done; i < line.qty; i++) {
      try {
        if (line.delivery === "code") {
          // 1) uploaded stock first, 2) otherwise buy live from the distributor
          const stock = await tx((db) => {
            const c = db.codes.find((c) => c.sku === line.sku && c.region === line.region && !c.orderId);
            if (c) c.orderId = o.id;
            return c;
          });
          const code = stock ? stock.code : await buyCode(line, o, routes[line.sku], i);
          delivered.push({ lineKey: key(line), sku: line.sku, label: line.label, code, source: stock ? "stock" : "distributor" });
        } else {
          const ref = await topup(line, o, routes[line.sku], i);
          delivered.push({ lineKey: key(line), sku: line.sku, label: line.label, topupRef: ref, to: line.fields, source: "distributor" });
        }
      } catch (e) {
        if (e instanceof SupplierPending) { awaiting.push({ lineKey: key(line), sku: line.sku, label: line.label, to: line.fields, kind: line.delivery, supplierOrderId: e.supplierOrderId, ref: e.displayRef }); break; }
        if (e instanceof ManualDelivery) manual.push(e.message);
        // Supplier balance ran out / out of stock: nothing was bought, so a top-up can be done by hand.
        else if (e.supplierEmpty && line.delivery === "topup") manual.push(`${line.label} for ${line.gameName} (${e.message})`);
        else if (e.supplierEmpty) errors.push(`${e.message}. Add supplier balance or upload a code, then press Approve`);
        else errors.push(e.message);
        break;
      }
    }
  }

  const result = await tx((db) => {
    const x = db.orders.find((x) => x.id === id);
    x.deliveries = delivered;
    const now = new Date().toISOString();
    if (errors.length) {
      x.status = "review";
      x.log.push({ at: now, msg: `Delivery problem, needs attention: ${errors.join("; ")}` });
    } else if (manual.length || awaiting.length) {
      x.awaiting = awaiting;
      x.status = "processing";
      x.log.push({ at: now, msg: manual.length ? `Waiting for manual top-up: ${manual.join("; ")}` : "Supplier is processing the top-up" });
    } else {
      x.status = "delivered";
      x.deliveredAt = now;
      x.log.push({ at: now, msg: "Delivered" });
      if (!x.pointsEarned) {
        x.pointsEarned = pointsFor(x.totalUsd);
        addPoints(db, x.email, x.pointsEarned);
      }
    }
    return x;
  });
  if (result.status === "delivered") sendReceipt(result);
  else notifyOwner(result);
  return result;
}

// Supplier webhook: a top-up that was still pending has finished (or was refunded).
export async function supplierUpdate(supplierOrderId, status, code = null) {
  const result = await tx((db) => {
    const x = db.orders.find((o) => o.status === "processing" && (o.awaiting || []).some((a) => a.supplierOrderId === supplierOrderId));
    if (!x) return null;
    const a = x.awaiting.find((a) => a.supplierOrderId === supplierOrderId);
    x.awaiting = x.awaiting.filter((y) => y !== a);
    const now = new Date().toISOString();
    if (status !== "completed") {
      x.status = "review";
      x.log.push({ at: now, msg: `Supplier ${status} order ${supplierOrderId}; needs attention` });
      return x;
    }
    if (a.kind === "code" && !code) {
      x.status = "review";
      x.log.push({ at: now, msg: `Supplier completed ${supplierOrderId} but sent no code; check their panel` });
      return x;
    }
    x.deliveries.push(a.kind === "code"
      ? { lineKey: a.lineKey, sku: a.sku, label: a.label, code, source: "distributor" }
      : { lineKey: a.lineKey, sku: a.sku, label: a.label, topupRef: a.ref || `S2T-${supplierOrderId.slice(0, 8)}`, to: a.to, source: "distributor" });
    x.log.push({ at: now, msg: `Supplier completed ${supplierOrderId}` });
    return x;
  });
  if (!result) return null;
  // Continue with any remaining units/lines (or finish the order).
  if (result.status === "processing" && !result.awaiting.length) {
    await tx((db) => { const x = db.orders.find((o) => o.id === result.id); x.status = "paid"; });
    return fulfill(result.id);
  }
  if (result.status === "review") notifyOwner(result);
  return result;
}

// What an order is waiting on from a supplier (used by the SEAGM webhook).
export async function awaitingEntry(supplierOrderId) {
  return read((db) => {
    for (const o of db.orders) {
      const a = o.status === "processing" && (o.awaiting || []).find((a) => a.supplierOrderId === supplierOrderId);
      if (a) return a;
    }
    return null;
  });
}

// Admin "Mark delivered" for top-ups done by hand on the supplier's site.
export async function completeManual(id, note) {
  const ref = `MANUAL-${String(note || "done").trim().slice(0, 40)}`;
  const result = await tx((db) => {
    const x = db.orders.find((x) => x.id === id);
    if (!x || x.status !== "processing") return x;
    for (const line of x.lines) {
      const done = x.deliveries.filter((d) => d.lineKey === key(line)).length;
      for (let i = done; i < line.qty; i++) {
        if (line.delivery === "code") return x; // codes must come from stock/supplier; use Approve after uploading
        x.deliveries.push({ lineKey: key(line), sku: line.sku, label: line.label, topupRef: ref, to: line.fields, source: "manual" });
      }
    }
    const now = new Date().toISOString();
    x.status = "delivered";
    x.deliveredAt = now;
    x.log.push({ at: now, msg: `Delivered manually (${ref})` });
    if (!x.pointsEarned) { x.pointsEarned = pointsFor(x.totalUsd); addPoints(db, x.email, x.pointsEarned); }
    return x;
  });
  if (result?.status === "delivered") sendReceipt(result);
  return result;
}

const key = (l) => `${l.sku}|${l.region}|${JSON.stringify(l.fields)}`;
