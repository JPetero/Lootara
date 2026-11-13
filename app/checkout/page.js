"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { useStore } from "@/components/Store";
import { methodsFor, METHOD_LABELS } from "@/lib/currency";

const BRAND = {
  gcash: "#2f7cf6", maya: "#3bd16f", grabpay: "#00b14f", "711": "#f47b20", card: "#8b7bff", paypal: "#2a8cdc",
  crypto: "#f7a600", qris: "#e02424", ovo: "#7c3aed", dana: "#118eea", fpx: "#1f3a93", tng: "#1667c4",
  paynow: "#7b2b8c", promptpay: "#1a4d8f", truemoney: "#ff7a00", momo: "#a50064", upi: "#ff7a00", pix: "#32bcad",
  sofort: "#ffb3c7", applepay: "#e5e7eb",
};

const post = (body) => fetch("/api/rewards", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) })
  .then(async (r) => { const j = await r.json(); if (!r.ok) throw new Error(j.error); return j; });

export default function Checkout() {
  const { cart, price, totalUsd, currency, setCurrency } = useStore();
  const router = useRouter();
  const methods = methodsFor(currency);
  const [method, setMethod] = useState(methods[0]);
  const [email, setEmail] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");

  // promo
  const [promoInput, setPromoInput] = useState("");
  const [promo, setPromo] = useState(null);
  const [promoErr, setPromoErr] = useState("");
  // points
  const [pts, setPts] = useState({ stage: "idle", code: "", token: null, balance: 0, use: true, msg: "" });

  useEffect(() => { if (!methods.includes(method)) setMethod(methods[0]); }, [currency]); // eslint-disable-line
  useEffect(() => { try { const e = localStorage.getItem("ggloot-email"); if (e) setEmail(e); } catch {} }, []);
  useEffect(() => { setPts((p) => ({ ...p, stage: "idle", token: null })); }, [email]);

  const promoUsd = promo ? Math.round(totalUsd * promo.percent) / 100 : 0;
  const pointsCap = Math.floor((totalUsd - promoUsd) * 0.5 * 100);
  const pointsUsd = pts.token && pts.use ? Math.min(pts.balance, pointsCap) / 100 : 0;
  const finalUsd = Math.max(0, totalUsd - promoUsd - pointsUsd);
  const earn = Math.floor(finalUsd * 100 * 0.02);

  const applyPromo = async () => {
    setPromoErr("");
    try { setPromo(await post({ action: "promo", code: promoInput, subtotalUsd: totalUsd })); }
    catch (e) { setPromo(null); setPromoErr(e.message); }
  };
  const sendCode = async () => {
    try { await post({ action: "sendCode", email }); setPts((p) => ({ ...p, stage: "sent", msg: `We sent a 6-digit code to ${email}.` })); }
    catch (e) { setPts((p) => ({ ...p, msg: e.message })); }
  };
  const verify = async () => {
    try { const r = await post({ action: "verify", email, code: pts.code }); setPts((p) => ({ ...p, stage: "ok", token: r.token, balance: r.balance, msg: "" })); }
    catch (e) { setPts((p) => ({ ...p, msg: e.message })); }
  };

  const submit = async (e) => {
    e.preventDefault();
    setBusy(true); setErr("");
    try { localStorage.setItem("ggloot-email", email); } catch {}
    const res = await fetch("/api/checkout", {
      method: "POST", headers: { "content-type": "application/json" },
      body: JSON.stringify({
        items: cart.map(({ sku, qty, region, fields }) => ({ sku, qty, region, fields })), email, currency, method,
        promo: promo?.code, usePoints: !!(pts.token && pts.use && pts.balance > 0), pointsToken: pts.token,
      }),
    });
    const data = await res.json();
    if (!res.ok) { setErr(data.error); setBusy(false); return; }
    router.push(data.redirect);
  };

  if (!cart.length) return (
    <div className="wrap narrow center page"><h1>Checkout</h1><p className="muted">Your cart is empty.</p><Link href="/#shop" className="btn primary">Browse games</Link></div>
  );

  return (
    <form className="wrap page checkout" onSubmit={submit}>
      <div>
        <h1>Checkout</h1>
        <section className="step">
          <h3><span className="step-n">1</span> Where should we send it?</h3>
          <label className="field"><span>Email</span><input type="email" required value={email} onChange={(e) => setEmail(e.target.value)} placeholder="you@example.com" /></label>
          <p className="small muted">Your receipt and codes go here. No account needed.</p>
        </section>
        <section className="step">
          <h3><span className="step-n">2</span> Payment method</h3>
          <div className="pay-grid">
            {methods.map((m) => (
              <button type="button" key={m} className={`pay ${m === method ? "on" : ""}`} style={{ "--brand": BRAND[m] || "#7cf5c4" }} onClick={() => setMethod(m)}>
                <span className="pay-dot" /><span className="pay-mark">{METHOD_LABELS[m].slice(0, 1)}</span>{METHOD_LABELS[m]}
              </button>
            ))}
          </div>
          {methods.length ? <p className="small muted">Showing methods for {currency}. Change the currency at the top to see others.</p>
            : <p className="small">We take payments in Philippine pesos for now. <button type="button" className="btn ghost sm" onClick={() => setCurrency("PHP")}>Switch to ₱ PHP</button></p>}
        </section>
        <section className="step rewards">
          <h3><span className="step-n">3</span> Rewards <span className="muted small">(optional)</span></h3>
          <div className="reward-row">
            <input placeholder="Promo code" value={promoInput} onChange={(e) => setPromoInput(e.target.value.toUpperCase())} />
            <button type="button" className="btn ghost" onClick={applyPromo} disabled={!promoInput}>Apply</button>
          </div>
          {promo && <p className="small accent">✓ {promo.code}: {promo.percent}% off</p>}
          {promoErr && <p className="err">{promoErr}</p>}

          <div className="points-box">
            <div className="row-between">
              <div><strong>◆ Loot Points</strong><p className="small muted" style={{ margin: 0 }}>Earn 2% back on every order. Spend them on your next one.</p></div>
              {pts.stage === "idle" && <button type="button" className="btn ghost sm" disabled={!/^\S+@\S+\.\S+$/.test(email)} onClick={sendCode}>Use my points</button>}
            </div>
            {pts.stage === "sent" && (
              <div className="reward-row">
                <input inputMode="numeric" maxLength={6} placeholder="6-digit code" value={pts.code} onChange={(e) => setPts({ ...pts, code: e.target.value.replace(/\D/g, "") })} />
                <button type="button" className="btn ghost" onClick={verify} disabled={pts.code.length !== 6}>Verify</button>
              </div>
            )}
            {pts.stage === "ok" && (
              <label className="toggle">
                <span>You have <b className="accent">{pts.balance}</b> points ({price(pts.balance / 100)}). Apply them?</span>
                <input type="checkbox" checked={pts.use} onChange={(e) => setPts({ ...pts, use: e.target.checked })} />
              </label>
            )}
            {pts.msg && <p className="small muted">{pts.msg}</p>}
          </div>
        </section>
      </div>
      <aside className="summary">
        <h3>Order summary</h3>
        <ul>
          {cart.map((l, i) => (
            <li key={i}><span>{l.qty}× {l.label}<br /><small className="muted">{l.gameName} · {l.region}</small></span><b>{price(l.price * l.qty)}</b></li>
          ))}
        </ul>
        <div className="row-between"><span>Fees</span><span className="accent">Free</span></div>
        {promoUsd > 0 && <div className="row-between"><span>Promo {promo.code}</span><span className="accent">−{price(promoUsd)}</span></div>}
        {pointsUsd > 0 && <div className="row-between"><span>Loot Points</span><span className="accent">−{price(pointsUsd)}</span></div>}
        <div className="row-between total"><span>Total</span><strong className="big">{price(finalUsd)}</strong></div>
        <p className="small muted earn">◆ You'll earn <b className="accent">{earn}</b> Loot Points</p>
        {err && <p className="err">{err}</p>}
        <button className="btn primary full" disabled={busy || !method}>{busy ? "Creating order…" : method ? `Pay with ${METHOD_LABELS[method]}` : "Choose a payment method"}</button>
        <p className="small muted center">🔒 Secure checkout. By paying you agree to our <Link href="/terms">terms</Link> and <Link href="/help#refunds">refund policy</Link>.</p>
      </aside>
    </form>
  );
}
