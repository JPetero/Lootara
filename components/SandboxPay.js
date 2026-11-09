"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { format } from "@/lib/currency";
import { useStore } from "./Store";

export default function SandboxPay({ id, token, amount, currency }) {
  const router = useRouter();
  const { setCart } = useStore();
  const [busy, setBusy] = useState(false);
  const pay = async () => {
    setBusy(true);
    await fetch("/api/pay", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ id, token }) });
    setCart([]);
    router.push(`/order/${id}?t=${token}`);
  };
  return (
    <div className="card pay-card">
      <div className="big">{format(amount, currency)}</div>
      <button className="btn primary full" onClick={pay} disabled={busy}>{busy ? "Processing…" : "Approve test payment"}</button>
    </div>
  );
}
