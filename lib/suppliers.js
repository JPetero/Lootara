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
  constructor(supplierOrderId, displayRef) { super(`Waiting for supplier ${supplierOrderId}`); this.supplierOrderId = supplierOrderId; this.displayRef = displayRef; }
}

async function s2t(path, opts = {}) {
  const key = process.env.S2T_API_KEY;
  if (!key) throw new Error("Shop2Topup is not configured (S2T_API_KEY)");
  const res = await fetch(`${S2T}${path}`, {
    ...opts,
    headers: { authorization: `Bearer ${key}`, "content-type": "application/json", ...(opts.headers || {}) },
  });
  const j = await res.json().catch(() => ({}));
  if (!j.success) {
    const e = new Error(`Shop2Topup ${path}: ${j.error?.message || j.error?.code || res.status}`);
    if (/insufficient|balance|out of stock/i.test(e.message)) e.supplierEmpty = true;
    throw e;
  }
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
  if (o?.status === "pending") throw new SupplierPending(order_id, `S2T-${order_id.slice(0, 8)}`);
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
  if (o?.status === "pending") throw new SupplierPending(order_id, `S2T-${order_id.slice(0, 8)}`);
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

/* ---------- SEAGM (direct top-ups + codes) ----------
 SEAGM_UID=...        account id from SEAGM business / API onboarding
 SEAGM_SECRET=...     secretKey they give you
 SEAGM_SANDBOX=1      use openapi.seagm.io (their test server); remove for live
 Product format (Supplier routing):
   "2987"                            recharge/card type_id; player fields mapped automatically
   "2987?charge_account=playerId&server_id=zoneId"   explicit mapping if auto-mapping is wrong
 Docs: https://doc.openapi.seagm.io
*/
const seagmBase = () => process.env.SEAGM_BASE || (process.env.SEAGM_SANDBOX ? "https://openapi.seagm.io" : "https://openapi.seagm.com");
const SEAGM_DONE = 10003, SEAGM_REFUNDED = 10004;

export const seagmSign = (params, secret) =>
  crypto.createHmac("sha256", secret).update(Object.keys(params).filter((k) => k !== "signature").sort().map((k) => `${k}=${params[k]}`).join("&")).digest("hex");

async function seagm(method, path, extra = {}) {
  const { SEAGM_UID: uid, SEAGM_SECRET: secret } = process.env;
  if (!uid || !secret) throw new Error("SEAGM is not configured (SEAGM_UID / SEAGM_SECRET)");
  const params = { uid, timestamp: Math.floor(Date.now() / 1000), ...extra };
  params.signature = seagmSign(params, secret);
  const qs = new URLSearchParams(params);
  const res = method === "GET"
    ? await fetch(`${seagmBase()}${path}?${qs}`)
    : await fetch(`${seagmBase()}${path}`, { method, headers: { "content-type": "application/x-www-form-urlencoded" }, body: qs });
  const j = await res.json().catch(() => ({}));
  if (Number(j.code) !== 200) {
    const info = j.error_info || {};
    const e = new Error(`SEAGM ${path}: ${info.info_message || j.msg || res.status}`);
    e.code = Number(info.info_code) || null;
    // Definite rejections (nothing was bought): safe to hand to the manual queue instead.
    if ([20033, 20107, 10417, 20125].includes(e.code)) e.supplierEmpty = true;
    throw e;
  }
  return j.data;
}

// type_id fields are fetched once and cached: [{ name, type, label, options, position }]
const seagmTypes = new Map();
async function seagmFields(typeId) {
  if (!seagmTypes.has(typeId)) {
    const d = await seagm("GET", `/v1/recharge-types/${typeId}`);
    seagmTypes.set(typeId, [...(d?.fields || [])].sort((a, b) => (a.position ?? 0) - (b.position ?? 0)));
  }
  return seagmTypes.get(typeId);
}

// Turns our checkout fields into SEAGM's named fields.
async function seagmPlayerParams(product, fields) {
  const [typeId, map] = product.split("?");
  if (map) {
    const out = {};
    for (const [theirs, ours] of new URLSearchParams(map)) out[theirs] = fields[ours] ?? ours;
    return { typeId, params: out };
  }
  const primary = fields.playerId || fields.riotId || fields.uid || fields.userId || Object.values(fields)[0] || "";
  const secondary = fields.zoneId || fields.server || fields.region || "";
  const out = {};
  let usedPrimary = false;
  for (const f of await seagmFields(typeId)) {
    if (f.type === "select" && f.options?.length) {
      const want = String(secondary).toLowerCase();
      const opt = f.options.find((o) => String(o.value).toLowerCase() === want || String(o.label).toLowerCase() === want);
      out[f.name] = opt ? opt.value : secondary;
    } else if (!usedPrimary) { out[f.name] = primary; usedPrimary = true; }
    else out[f.name] = secondary;
  }
  return { typeId, params: out };
}

// Finished, still running, or refunded: shared by top-ups, codes and the webhook.
function seagmOutcome(o, ref) {
  const st = Number(o?.status_code);
  if (st === SEAGM_DONE) return "done";
  if (st === SEAGM_REFUNDED || Number(o?.pay_status_code) === 3 || Number(o?.refunded_amount) > 0) throw new Error(`SEAGM refunded order ${ref}${o?.refunded_reason ? `: ${o.refunded_reason}` : ""}`);
  return "pending";
}
const seagmCard = (o) => { const c = o?.cards?.[0]; return c ? [c.card_number, c.card_pin && `PIN ${c.card_pin}`].filter(Boolean).join(" / ") : null; };
const seagmGet = (kind, ref) => seagm("GET", `/v1/${kind}/${encodeURIComponent(ref)}`, { query_type: "mchOrderId" });

// Look up our own order id first, so a retry never buys twice.
async function seagmRun(kind, ref, create) {
  let o = await seagmGet(kind, ref).catch(() => null);
  if (!o) o = await create();
  for (let i = 0; i < 8 && seagmOutcome(o, ref) === "pending"; i++) {
    await sleep(2500);
    o = await seagmGet(kind, ref);
  }
  if (seagmOutcome(o, ref) === "pending") throw new SupplierPending(ref, `SEAGM-${o?.id || ref}`);
  return o;
}

export async function seagmOrder(product, fields, ref) {
  const { typeId, params } = await seagmPlayerParams(product, fields);
  const o = await seagmRun("recharge-orders", ref, () => seagm("POST", "/v1/recharge-orders", { type_id: typeId, buy_amount: 1, mch_order_id: ref, ...params }));
  return `SEAGM-${o.id || ref}`;
}

export async function seagmVoucher(product, ref) {
  const o = await seagmRun("card-orders", ref, () => seagm("POST", "/v1/card-orders", { type_id: product.split("?")[0], buy_amount: 1, mch_order_id: ref }));
  const code = seagmCard(o);
  if (!code) throw new Error(`SEAGM order ${ref} finished without a code; check their panel`);
  return code;
}

// Webhook: ask SEAGM for the real state (their docs say queries beat callbacks).
export async function seagmCheck(ref, kind) {
  const o = await seagmGet(kind === "code" ? "card-orders" : "recharge-orders", ref);
  try {
    if (seagmOutcome(o, ref) === "pending") return { status: "pending" };
  } catch { return { status: "refunded" }; }
  return { status: "completed", code: kind === "code" ? seagmCard(o) : null };
}

export function verifySEAGM(body) {
  const secret = process.env.SEAGM_SECRET;
  if (!secret || !body?.signature) return false;
  const a = Buffer.from(seagmSign(body, secret)), b = Buffer.from(String(body.signature).toLowerCase());
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

export const seagmTest = async () => {
  const d = await seagm("GET", "/v1/me");
  return `Connected${process.env.SEAGM_SANDBOX ? " (sandbox)" : ""}. Balance: ${d?.balance ?? d?.credits ?? "?"} ${d?.currency || ""}`.trim();
};

export const SUPPLIERS = {
  seagm: { label: "SEAGM (auto)", configured: () => !!process.env.SEAGM_SECRET, test: seagmTest },
  s2t: { label: "Shop2Topup (auto)", configured: () => !!process.env.S2T_API_KEY, test: s2tTest },
  manual: { label: "Manual (I top up by hand)" },
  smile: { label: "Smile.one", configured: () => !!process.env.SMILE_KEY, test: smileTest },
  unipin: { label: "UniPin", configured: () => !!process.env.UNIPIN_SECRET, test: unipinTest },
};
