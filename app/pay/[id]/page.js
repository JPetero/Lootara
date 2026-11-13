import { notFound } from "next/navigation";
import { getOrder } from "@/lib/orders";
import { METHOD_LABELS } from "@/lib/currency";
import SandboxPay from "@/components/SandboxPay";

// Stand-in for the payment provider's hosted page (GCash / card / PayPal …).
export default async function Pay({ params, searchParams }) {
  const { id } = await params;
  const { t } = await searchParams;
  const order = await getOrder(id, t);
  if (!order) notFound();
  return (
    <div className="wrap narrow page center">
      <span className="eyebrow">Sandbox payment</span>
      <h1>{METHOD_LABELS[order.method]}</h1>
      <p className="muted">This screen stands in for the real payment provider while GG Loot is in demo mode. No money moves.</p>
      <SandboxPay id={order.id} token={order.token} amount={order.totalUsd} currency={order.currency} />
    </div>
  );
}
