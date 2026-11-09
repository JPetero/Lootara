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

export const SUPPLIERS = {
  manual: { label: "Manual (I top up by hand)" },
  smile: { label: "Smile.one", configured: () => !!process.env.SMILE_KEY, test: smileTest },
  unipin: { label: "UniPin", configured: () => !!process.env.UNIPIN_SECRET, test: unipinTest },
};
