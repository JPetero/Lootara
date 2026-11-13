import crypto from "node:crypto";

/*
 Payment providers. Each one is enabled only when its secret key is set in .env.local,
 otherwise checkout falls back to the built-in sandbox page (no money moves).

 PayMongo (Philippines): GCash, Maya, GrabPay, cards, 7-Eleven/billease.
   PAYMONGO_SECRET_KEY=sk_test_...      (dashboard.paymongo.com → Developers)
   PAYMONGO_WEBHOOK_SECRET=whsk_...     (created when you add the webhook below)
   Webhook URL to register: https://YOUR-DOMAIN/api/webhooks/paymongo  (event: checkout_session.payment.paid)
   PayMongo only charges in PHP, so PHP orders route here.

 Other regions: add Xendit (ID/MY/TH/VN), Xsolla or PayPal (global) the same way.
*/

const PAYMONGO_METHOD = { gcash: "gcash", maya: "paymaya", grabpay: "grab_pay", card: "card", "711": "seven_eleven" };

export function providerFor(order) {
  if (process.env.PAYMONGO_SECRET_KEY && order.currency === "PHP" && PAYMONGO_METHOD[order.method]) return "paymongo";
  return "sandbox";
}

export async function createPayment(order, origin) {
  const provider = providerFor(order);
  if (provider === "sandbox") return { provider, url: `/pay/${order.id}?t=${order.token}` };

  // PayMongo's minimum per checkout is ₱20. Tiny top-ups can be bundled in the cart.
  if (order.totalLocal < 20) throw new Error("GCash/Maya/card payments need at least ₱20. Add another item to your cart.");
  const auth = "Basic " + Buffer.from(process.env.PAYMONGO_SECRET_KEY + ":").toString("base64");
  const res = await fetch("https://api.paymongo.com/v1/checkout_sessions", {
    method: "POST",
    headers: { authorization: auth, "content-type": "application/json" },
    body: JSON.stringify({
      data: {
        attributes: {
          // One line with the final total, so promo and points discounts are included
          line_items: [{
            name: order.lines.map((l) => `${l.qty}x ${l.label}`).join(", ").slice(0, 250),
            quantity: 1,
            amount: Math.round(order.totalLocal * 100),
            currency: "PHP",
          }],
          payment_method_types: [PAYMONGO_METHOD[order.method]],
          reference_number: order.id,
          description: `GG Loot order ${order.id}`,
          billing: { email: order.email },
          send_email_receipt: false,
          success_url: `${origin}/order/${order.id}?t=${order.token}`,
          cancel_url: `${origin}/checkout`,
          metadata: { orderId: order.id },
        },
      },
    }),
  });
  const json = await res.json();
  if (!res.ok) throw new Error(json.errors?.[0]?.detail || "Payment provider error. Try another method.");
  return { provider, url: json.data.attributes.checkout_url, ref: json.data.id };
}

// Verifies PayMongo's "Paymongo-Signature: t=...,te=...,li=..." header.
export function verifyPaymongo(rawBody, header) {
  const secret = process.env.PAYMONGO_WEBHOOK_SECRET;
  if (!secret || !header) return false;
  const parts = Object.fromEntries(header.split(",").map((p) => p.split("=")));
  const expected = crypto.createHmac("sha256", secret).update(`${parts.t}.${rawBody}`).digest("hex");
  const given = parts.li || parts.te || "";
  return given.length === expected.length && crypto.timingSafeEqual(Buffer.from(given), Buffer.from(expected));
}
