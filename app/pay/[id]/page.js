import { notFound, redirect } from "next/navigation";
import { getOrder } from "@/lib/orders";
import { METHOD_LABELS } from "@/lib/currency";
import { providerFor, gcashAccount } from "@/lib/payments";
import SandboxPay from "@/components/SandboxPay";
import GcashPay from "@/components/GcashPay";

export const dynamic = "force-dynamic";

// Manual GCash instructions, or the stand-in for a payment provider's page in demo mode.
export default async function Pay({ params, searchParams }) {
  const { id } = await params;
  const { t } = await searchParams;
  const order = await getOrder(id, t);
  if (!order) notFound();
  if (order.status !== "pending") redirect(`/order/${order.id}?t=${order.token}`);
  const provider = providerFor(order);

  if (provider === "gcash_manual") {
    const acct = gcashAccount();
    return (
      <div className="wrap narrow page">
        <span className="eyebrow">Pay with GCash</span>
        <h1>Almost there!</h1>
        <p className="muted">Send the payment from your GCash app, then enter the reference number so we can deliver your order.</p>
        <GcashPay id={order.id} token={order.token} amount={order.totalLocal} number={acct.number} name={acct.name} qr={acct.qr} />
      </div>
    );
  }
  if (provider !== "sandbox") notFound();
  return (
    <div className="wrap narrow page center">
      <span className="eyebrow">Sandbox payment</span>
      <h1>{METHOD_LABELS[order.method]}</h1>
      <p className="muted">This screen stands in for the real payment provider while GG Loot is in demo mode. No money moves.</p>
      <SandboxPay id={order.id} token={order.token} amount={order.totalUsd} currency={order.currency} />
    </div>
  );
}
