import crypto from "node:crypto";
import { smileOrder, unipinOrder, s2tOrder, s2tVoucher, seagmOrder, seagmVoucher } from "./suppliers";

// Thrown when a line must be delivered by hand from /admin.
export class ManualDelivery extends Error {}

/*
 Distributor adapters: where codes and top-ups actually come from.

 Reloadly (gift cards worldwide: Roblox, PSN, Xbox, Steam, Google Play, Razer Gold...)
   RELOADLY_CLIENT_ID=...
   RELOADLY_CLIENT_SECRET=...
   RELOADLY_SANDBOX=1            (remove for live)
   Then map each SKU+region to a Reloadly productId in RELOADLY_PRODUCTS below.
   Find IDs in the Reloadly dashboard or via GET /products?countryCode=PH.

 Direct top-ups (MLBB, Free Fire, Genshin...) come from a SEA reseller such as
 Moogold, Smile.one or UniPin. Each has its own API; implement it in `topup()`.

 Behaviour without configuration:
   - demo mode (PAYMENTS_LIVE unset): returns fake DEMO codes so the flow can be tested
   - live mode: throws, which puts the order in "review" so you can deliver by hand
     (upload a code in /admin and press Approve) instead of selling something you can't supply.
*/

// "sku|region" -> Reloadly productId. Fill these in after your Reloadly account is approved.
export const RELOADLY_PRODUCTS = {
  // "roblox-1|Global": 12345,
  // "psn-0|United States": 23456,
};

const live = () => process.env.PAYMENTS_LIVE === "1";
const demoCode = () => {
  const s = () => crypto.randomBytes(2).toString("hex").toUpperCase();
  return `DEMO-${s()}-${s()}-${s()}`;
};

export async function buyCode(line, order, route, unit = 0) {
  if (route?.supplier === "seagm" && route.product) return seagmVoucher(route.product, `${order.id}-${line.sku}-${unit}`);
  if (route?.supplier === "s2t" && route.product) return s2tVoucher(route.product, `${order.id}-${line.sku}-${unit}`);
  const productId = RELOADLY_PRODUCTS[`${line.sku}|${line.region}`];
  if (process.env.RELOADLY_CLIENT_ID && productId) return reloadlyBuy(productId, line, order);
  if (live()) throw new Error(`No supplier configured for ${line.sku} (${line.region})`);
  return demoCode();
}

// route = { supplier: "smile" | "unipin" | "manual", product } from /admin "Supplier routing"
export async function topup(line, order, route, unit = 0) {
  const ref = `${order.id}-${line.sku}-${unit}`; // stable, so a retry can't double-order at UniPin
  if (route?.supplier === "seagm" && route.product) return seagmOrder(route.product, line.fields, ref);
  if (route?.supplier === "s2t" && route.product) return s2tOrder(route.product, line.fields, ref);
  if (route?.supplier === "smile" && route.product) return smileOrder(route.product, line.fields);
  if (route?.supplier === "unipin" && route.product) return unipinOrder(route.product, line.fields, ref);
  if (route?.supplier === "manual" || live()) throw new ManualDelivery(`${line.label} for ${line.gameName}`);
  return `TOPUP-${crypto.randomBytes(4).toString("hex").toUpperCase()}`;
}

/* ---------- Reloadly ---------- */
let tokenCache = { token: null, exp: 0 };
const base = () => (process.env.RELOADLY_SANDBOX ? "https://giftcards-sandbox.reloadly.com" : "https://giftcards.reloadly.com");

async function reloadlyToken() {
  if (tokenCache.token && Date.now() < tokenCache.exp) return tokenCache.token;
  const res = await fetch("https://auth.reloadly.com/oauth/token", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      client_id: process.env.RELOADLY_CLIENT_ID,
      client_secret: process.env.RELOADLY_CLIENT_SECRET,
      grant_type: "client_credentials",
      audience: base(),
    }),
  });
  const j = await res.json();
  if (!res.ok) throw new Error(`Reloadly auth failed: ${j.message || res.status}`);
  tokenCache = { token: j.access_token, exp: Date.now() + (j.expires_in - 60) * 1000 };
  return j.access_token;
}

async function reloadlyBuy(productId, line, order) {
  const token = await reloadlyToken();
  const headers = { authorization: `Bearer ${token}`, "content-type": "application/json", accept: "application/com.reloadly.giftcards-v1+json" };
  const res = await fetch(`${base()}/orders`, {
    method: "POST",
    headers,
    body: JSON.stringify({
      productId,
      quantity: 1,
      unitPrice: line.faceUsd ?? line.unitUsd,
      customIdentifier: `${order.id}-${crypto.randomBytes(3).toString("hex")}`,
      senderName: "GG Loot",
    }),
  });
  const j = await res.json();
  if (!res.ok) throw new Error(`Reloadly order failed: ${j.message || res.status}`);
  const cards = await fetch(`${base()}/orders/transactions/${j.transactionId}/cards`, { headers }).then((r) => r.json());
  const c = cards?.[0];
  if (!c) throw new Error("Reloadly returned no card");
  return c.pinCode ? `${c.cardNumber} / PIN ${c.pinCode}` : c.cardNumber;
}
