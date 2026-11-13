"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { useStore } from "./Store";

function Copy({ text, label }) {
  const [done, setDone] = useState(false);
  return (
    <button type="button" className="btn ghost sm" onClick={() => { navigator.clipboard?.writeText(text); setDone(true); setTimeout(() => setDone(false), 1500); }}>
      {done ? "Copied ✓" : label || "Copy"}
    </button>
  );
}

// Manual GCash: buyer sends money to the owner's GCash, then submits the reference number.
export default function GcashPay({ id, token, amount, number, name, qr }) {
  const router = useRouter();
  const { setCart } = useStore();
  const [ref, setRef] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const digits = ref.replace(/\D/g, "");
  const amountText = `₱${amount.toLocaleString("en-PH", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

  const submit = async (e) => {
    e.preventDefault();
    setBusy(true);
    setErr("");
    try {
      const r = await fetch("/api/pay/gcash", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ id, token, ref: digits }) });
      const j = await r.json();
      if (!r.ok) throw new Error(j.error || "Something went wrong. Try again.");
      setCart([]);
      router.push(`/order/${id}?t=${token}`);
    } catch (e) {
      setErr(e.message);
      setBusy(false);
    }
  };

  return (
    <form className="card gcash" onSubmit={submit}>
      <div className="gcash-amount">
        <span className="muted small">Send exactly</span>
        <div className="row-between"><span className="big">{amountText}</span><Copy text={amount.toFixed(2)} label="Copy amount" /></div>
      </div>
      <div className="gcash-to">
        <span className="muted small">To this GCash number</span>
        <div className="row-between"><span className="gcash-number">{number}</span><Copy text={number.replace(/\D/g, "")} label="Copy number" /></div>
        {name && <span className="small">Account name: <b>{name}</b></span>}
      </div>
      {qr && <img className="gcash-qr" src={qr} alt="GCash QR code" />}
      <ol className="gcash-steps small">
        <li>Open GCash and tap <b>Send</b> → <b>Express Send</b>{qr ? ", or scan the QR code" : ""}.</li>
        <li>Send <b>{amountText}</b>. A different amount slows down your order.</li>
        <li>Copy the <b>Ref No.</b> from your GCash receipt and paste it below.</li>
      </ol>
      <label className="field">
        <span>GCash reference number</span>
        <input inputMode="numeric" autoComplete="off" placeholder="e.g. 1012 345 678901" value={ref} onChange={(e) => setRef(e.target.value.replace(/[^\d ]/g, ""))} />
      </label>
      {err && <p className="err">{err}</p>}
      <button className="btn primary full" disabled={busy || digits.length < 10}>{busy ? "Sending…" : "I've paid, confirm my order"}</button>
      <p className="small muted center">We check every payment by hand, usually within a few minutes. Unpaid orders expire after 2 hours.</p>
    </form>
  );
}
