import crypto from "node:crypto";
import { tx, read } from "./db";
import { sendCodeEmail } from "./email";

/*
 Loot Points: every delivered order earns 2% back (1 point = $0.01).
 Built for repeat buyers: small, frequent top-ups add up.

 There are no accounts, so spending points needs proof you own the email:
 we email a 6-digit code, and a verified code gives a short-lived signed token
 that checkout accepts. Knowing someone's email is not enough to spend their points.
*/
export const EARN_RATE = 0.02;
export const MAX_POINTS_SHARE = 0.5; // points can cover at most half an order

const SECRET = process.env.SESSION_SECRET || (globalThis.__lootSecret ??= crypto.randomBytes(32).toString("hex"));
const norm = (e) => String(e || "").toLowerCase().trim();

export const pointsFor = (usd) => Math.floor(usd * 100 * EARN_RATE);
export const balanceOf = async (email) => read((db) => db.points?.[norm(email)] || 0);

export function addPoints(db, email, n) {
  db.points ??= {};
  db.points[norm(email)] = Math.max(0, (db.points[norm(email)] || 0) + n);
}

export async function sendLoginCode(email) {
  email = norm(email);
  if (!/^\S+@\S+\.\S+$/.test(email)) throw new Error("Enter a valid email.");
  const code = String(crypto.randomInt(100000, 1000000));
  await tx((db) => {
    db.otps ??= {};
    db.otps[email] = { hash: hash(code), exp: Date.now() + 10 * 60 * 1000, tries: 0 };
  });
  await sendCodeEmail(email, code);
}

export async function verifyLoginCode(email, code) {
  email = norm(email);
  const ok = await tx((db) => {
    const o = db.otps?.[email];
    if (!o || o.exp < Date.now() || o.tries >= 5) return false;
    o.tries++;
    if (o.hash !== hash(String(code).trim())) return false;
    delete db.otps[email];
    return true;
  });
  if (!ok) throw new Error("That code is wrong or expired.");
  return { token: sign(email), balance: await balanceOf(email) };
}

// Signed "email|expiry" token, valid for 30 minutes.
export function sign(email) {
  const exp = Date.now() + 30 * 60 * 1000;
  const body = `${norm(email)}|${exp}`;
  return `${Buffer.from(body).toString("base64url")}.${mac(body)}`;
}

export function verifyToken(token, email) {
  const [b, sig] = String(token || "").split(".");
  if (!b || !sig) return false;
  const body = Buffer.from(b, "base64url").toString();
  const [e, exp] = body.split("|");
  const good = mac(body);
  return sig.length === good.length && crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(good)) && e === norm(email) && Number(exp) > Date.now();
}

const mac = (s) => crypto.createHmac("sha256", SECRET).update(s).digest("base64url");
const hash = (s) => crypto.createHmac("sha256", SECRET).update("otp:" + s).digest("hex");

/* ---------- Promo codes (managed in /admin) ---------- */
export function findPromo(db, code, subtotalUsd) {
  const p = (db.promos || []).find((x) => x.code === String(code || "").trim().toUpperCase());
  if (!p || !p.active) throw new Error("That promo code isn't valid.");
  if (p.maxUses && p.uses >= p.maxUses) throw new Error("That promo code has been fully used.");
  if (subtotalUsd < (p.minUsd || 0)) throw new Error(`This code needs an order of at least $${p.minUsd}.`);
  return p;
}

export const promoDiscount = (p, subtotalUsd) => Math.round(subtotalUsd * (p.percent / 100) * 100) / 100;
