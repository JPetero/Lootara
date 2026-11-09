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

export default function Checkout() {
  const { cart, price, totalUsd, currency } = useStore();
  const router = useRouter();
  const methods = methodsFor(currency);
  const [method, setMethod] = useState(methods[0]);
  const [email, setEmail] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");

  useEffect(() => { if (!methods.includes(method)) setMethod(methods[0]); }, [currency]); // eslint-disable-line

  const submit = async (e) => {
    e.preventDefault();
    setBusy(true); setErr("");
    const res = await fetch("/api/checkout", {
      method: "POST", headers: { "content-type": "application/json" },
      body: JSON.stringify({ items: cart.map(({ sku, qty, region, fields }) => ({ sku, qty, region, fields })), email, currency, method }),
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
          <p className="small muted">Receipt and codes go here. No account needed.</p>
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
          <p className="small muted">Showing methods for {currency}. Change currency at the top to see others.</p>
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
        <div className="row-between total"><span>Total</span><strong className="big">{price(totalUsd)}</strong></div>
        {err && <p className="err">{err}</p>}
        <button className="btn primary full" disabled={busy}>{busy ? "Creating order…" : `Pay with ${METHOD_LABELS[method]}`}</button>
        <p className="small muted center">🔒 Secured checkout. By paying you agree to our <Link href="/help#refunds">refund policy</Link>.</p>
      </aside>
    </form>
  );
}
