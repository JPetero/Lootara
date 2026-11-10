import crypto from "node:crypto";

/*
 Direct top-up suppliers. Each SKU is routed in /admin -> "Supplier routing" to
 { supplier, product }. Product formats:
   smile   "mobilelegends:13"        (Smile.one product slug : productid)
   unipin  "MLBBD_PH:123"            (UniPin game_code : denomination_id)

 Smile.one   SMILE_UID, SMILE_EMAIL, SMILE_KEY, SMILE_REGION (e.g. "ph"; blank = default site)
 UniPin      UNIPIN_PARTNER_ID, UNIPIN_SECRET, UNIPIN_SANDBOX=1 (uses dev-api)

 These follow the suppliers' partner API docs as published; confirm field names with
 the docs they send you, and use "Test connection" in /admin before going live.
*/

/* ---------- Smile.one ---------- */
const smileBase = () => `https://www.smile.one${process.env.SMILE_REGION ? `/${process.env.SMILE_REGION}` : ""}/smilecoin/api`;

// sign = md5(md5("k1=v1&k2=v2&...&" + key)), keys sorted
export function smileSign(params, key) {
  const s = Object.keys(params).sort().map((k) => `${k}=${params[k]}`).join("&") + `&${key}`;
  const md5 = (x) => crypto.createHash("md5").update(x).digest("hex");
  return md5(md5(s));
}

async function smile(path, extra) {
  const { SMILE_UID: uid, SMILE_EMAIL: email, SMILE_KEY: key } = process.env;
  if (!uid || !email || !key) throw new Error("Smile.one is not configured (SMILE_UID / SMILE_EMAIL / SMILE_KEY)");
  const params = { uid, email, time: Math.floor(Date.now() / 1000), ...extra };
  params.sign = smileSign(params, key);
  const res = await fetch(`${smileBase()}/${path}`, { method: "POST", headers: { "content-type": "application/x-www-form-urlencoded" }, body: new URLSearchParams(params) });
  const j = await res.json().catch(() => ({}));
  if (j.status !== 200) throw new Error(`Smile.one ${path}: ${j.message || res.status}`);
  return j;
}

export const smileOrder = async (product, fields) => {
  const [prod, productid] = product.split(":");
  const j = await smile("createorder", { product: prod, productid, userid: fields.playerId || fields.uid || "", zoneid: fields.zoneId || fields.server || "" });
  return `SMILE-${j.order_id || j.data?.order_id || "ok"}`;
};
export const smileTest = async () => {
  const j = await smile("querypoints", { product: "mobilelegends" });
  return `Connected. Balance: ${j.smile_points ?? j.data?.smile_points ?? "?"} Smile Coins`;
};

/* ---------- UniPin ---------- */
const uniBase = () => (process.env.UNIPIN_SANDBOX ? "https://dev-api.unipin.com" : "https://api.unipin.com");

async function unipin(path, body = {}) {
  const { UNIPIN_PARTNER_ID: partnerid, UNIPIN_SECRET: secret } = process.env;
  if (!partnerid || !secret) throw new Error("UniPin is not configured (UNIPIN_PARTNER_ID / UNIPIN_SECRET)");
  const timestamp = String(Math.floor(Date.now() / 1000));
  const auth = crypto.createHmac("sha256", secret).update(partnerid + timestamp + path).digest("hex");
  const res = await fetch(`${uniBase()}/${path}`, {
    method: "POST",
    headers: { partnerid, timestamp, path, auth, "content-type": "application/json" },
    body: JSON.stringify(body),
  });
  const j = await res.json().catch(() => ({}));
  if (j.status !== 1) throw new Error(`UniPin ${path}: ${j.reason || res.status}`);
  return j;
}

export const unipinOrder = async (product, fields, ref) => {
  const [game_code, denomination_id] = product.split(":");
  const j = await unipin("in-game-topup/order/create", {
    game_code, denomination_id, request_id: ref,
    fields: { userid: fields.playerId || fields.uid || "", zoneid: fields.zoneId || fields.server || "" },
  });
  return `UNIPIN-${j.order_id || j.transaction_number || ref}`;
};
export const unipinTest = async () => {
  const j = await unipin("in-game-topup/list");
  return `Connected. ${j.game_list?.length ?? 0} games available`;
};

/* ---------- Shop2Topup (self-serve API keys, no approval queue) ----------
 S2T_API_KEY="keyId.secret"   from shop2topup.com > API Access
 S2T_WEBHOOK_SECRET=...       from the reseller panel webhook settings
 Product format: the sub_category_id from their catalog (e.g. "12345").
 Docs: https://shop2topup.com/en/reseller-api  (no sandbox: test with the smallest pack)
*/
const S2T = process.env.S2T_BASE || "https://shop2topup.com/api/endpoints/v1"; // S2T_BASE only for local mocks

// Raised when the supplier accepted the order but hasn't finished it yet; the webhook completes it.
export class SupplierPending extends Error {
  constructor(supplierOrderId) { super(`Waiting for supplier ${supplierOrderId}`); this.supplierOrderId = supplierOrderId; }
}

async function s2t(path, opts = {}) {
  const key = process.env.S2T_API_KEY;
  if (!key) throw new Error("Shop2Topup is not configured (S2T_API_KEY)");
  const res = await fetch(`${S2T}${path}`, {
    ...opts,
    headers: { authorization: `Bearer ${key}`, "content-type": "application/json", ...(opts.headers || {}) },
  });
  const j = await res.json().catch(() => ({}));
  if (!j.success) throw new Error(`Shop2Topup ${path}: ${j.error?.message || j.error?.code || res.status}`);
  return j.data ?? j;
}

// Their order_id must be a UUID we generate; derive it from our ref so retries are idempotent.
const uuidFrom = (ref) => {
  const h = crypto.createHash("sha256").update(ref).digest("hex");
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-4${h.slice(13, 16)}-a${h.slice(17, 20)}-${h.slice(20, 32)}`;
};
const s2tRequirements = (fields) => ({ player_id: fields.playerId || fields.riotId || fields.uid || "", ...(fields.zoneId || fields.server ? { server: fields.zoneId || fields.server } : {}) });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const voucherText = (v) => (v ? [v.code, v.serial_number && `Serial ${v.serial_number}`].filter(Boolean).join(" / ") : null);

// Gift card / key purchase: returns the code text.
export async function s2tVoucher(product, ref) {
  const order_id = uuidFrom(ref);
  let o = await s2t("/orders/create", { method: "POST", body: JSON.stringify({ order_id, sub_category_id: product, quantity: 1, requirements: {} }) });
  for (let i = 0; i < 8 && o?.status === "pending"; i++) {
    await sleep(2500);
    o = await s2t(`/orders/${order_id}`);
  }
  if (o?.status === "completed" && o.vouchers?.length) return voucherText(o.vouchers[0]);
  if (o?.status === "pending") throw new SupplierPending(order_id);
  throw new Error(`Shop2Topup voucher ${o?.status || "failed"}`);
}
export { voucherText };

export async function s2tOrder(product, fields, ref) {
  const order_id = uuidFrom(ref);
  let o = await s2t("/orders/create", {
    method: "POST",
    body: JSON.stringify({ order_id, sub_category_id: product, quantity: 1, requirements: s2tRequirements(fields) }),
  });
  // Most top-ups finish in seconds: poll briefly, otherwise the webhook finishes the order.
  for (let i = 0; i < 8 && o?.status === "pending"; i++) {
    await sleep(2500);
    o = await s2t(`/orders/${order_id}`);
  }
  if (o?.status === "completed") return `S2T-${order_id.slice(0, 8)}`;
  if (o?.status === "pending") throw new SupplierPending(order_id);
  throw new Error(`Shop2Topup order ${o?.status || "failed"}`);
}

export async function s2tPlayer(product, fields) {
  const d = await s2t("/player/validate", { method: "POST", body: JSON.stringify({ sub_category_id: product, ...s2tRequirements(fields) }) });
  return d.player_name || d.name || null;
}

export const s2tTest = async () => {
  const d = await s2t("/account");
  return `Connected${d.status ? ` (${d.status})` : ""}`;
};

export function verifyS2T(raw, header) {
  const secret = process.env.S2T_WEBHOOK_SECRET;
  if (!secret || !header) return false;
  const want = `sha256=${crypto.createHmac("sha256", secret).update(raw).digest("hex")}`;
  const a = Buffer.from(want), b = Buffer.from(String(header));
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}
export { uuidFrom };

export const SUPPLIERS = {
  s2t: { label: "Shop2Topup (auto)", configured: () => !!process.env.S2T_API_KEY, test: s2tTest },
  manual: { label: "Manual (I top up by hand)" },
  smile: { label: "Smile.one", configured: () => !!process.env.SMILE_KEY, test: smileTest },
  unipin: { label: "UniPin", configured: () => !!process.env.UNIPIN_SECRET, test: unipinTest },
};
