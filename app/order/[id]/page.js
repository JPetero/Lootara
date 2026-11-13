import { notFound } from "next/navigation";
import Link from "next/link";
import { getOrder } from "@/lib/orders";
import { format } from "@/lib/currency";
import CopyCode from "@/components/CopyCode";

export const dynamic = "force-dynamic";

const STATUS = {
  pending: ["Awaiting payment", "We're waiting for your payment."],
  verifying: ["Checking your payment", "We're matching your GCash reference number. This usually takes a few minutes. We'll email you when it's delivered."],
  paid: ["Payment received", "Delivering your items…"],
  review: ["Quick security check", "First large order on this email. A team member will release it shortly (usually under 15 minutes)."],
  processing: ["Topping up your account", "Our team is crediting your account now. This usually takes under 15 minutes."],
  delivered: ["Delivered!", "Enjoy your loot. A copy has been sent to your email."],
  failed: ["Order failed", "You have not been charged, or a refund is on the way."],
  expired: ["Order expired", "This order was not paid in time. Any points you used have been returned."],
};

export default async function OrderPage({ params, searchParams }) {
  const { id } = await params;
  const { t } = await searchParams;
  const o = await getOrder(id, t);
  if (!o) notFound();
  const [title, defaultSub] = STATUS[o.status];
  const sub = o.status === "failed" && o.failReason ? `${o.failReason} If you did pay, reply to your order email with a screenshot of your GCash receipt.` : defaultSub;
  const steps = ["pending", "paid", "delivered"];
  const at = ["review", "processing"].includes(o.status) ? 1 : o.status === "verifying" ? 0 : steps.indexOf(o.status);

  return (
    <div className="wrap narrow page">
      <div className={`status-hero ${o.status}`}>
        <div className="status-icon">{o.status === "delivered" ? "✓" : o.status === "failed" ? "!" : "…"}</div>
        <h1>{title}</h1>
        <p className="muted">{sub}</p>
      </div>
      {o.status === "pending" && <div className="center"><Link href={`/pay/${o.id}?t=${o.token}`} className="btn primary">Finish paying</Link></div>}
      {o.gcashRef && <p className="center small muted">GCash ref {o.gcashRef}</p>}
      <ol className="progress">
        {["Ordered", "Paid", "Delivered"].map((s, i) => <li key={s} className={i <= at ? "on" : ""}>{s}</li>)}
      </ol>

      {o.deliveries.length > 0 && (
        <section className="card">
          <h3>Your items</h3>
          {o.deliveries.map((d, i) => (
            <div key={i} className="delivery">
              <strong>{d.label}</strong>
              {d.code ? <CopyCode code={d.code} /> : <span className="muted small">Credited to {Object.values(d.to).join(" / ")} · Ref {d.topupRef}</span>}
            </div>
          ))}
        </section>
      )}

      <section className="card">
        <div className="row-between"><span className="muted">Order</span><code>{o.id}</code></div>
        <div className="row-between"><span className="muted">Email</span><span>{o.email}</span></div>
        {o.promoUsd > 0 && <div className="row-between"><span className="muted">Promo {o.promoCode}</span><span className="accent">−{format(o.promoUsd, o.currency)}</span></div>}
        {o.pointsUsed > 0 && <div className="row-between"><span className="muted">Loot Points used</span><span className="accent">−{format(o.pointsUsed / 100, o.currency)}</span></div>}
        <div className="row-between"><span className="muted">Total</span><strong>{format(o.totalUsd, o.currency)}</strong></div>
        {o.pointsEarned > 0 && <div className="row-between"><span className="muted">Loot Points earned</span><b className="accent">+{o.pointsEarned} ◆</b></div>}
      </section>
      <div className="center"><Link href="/#shop" className="btn ghost">Continue shopping</Link></div>
    </div>
  );
}
