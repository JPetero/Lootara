import crypto from "node:crypto";

/*
 Payment providers. Each one is enabled only when its secret key is set in .env.local,
 otherwise checkout falls back to the built-in sandbox page (no money moves).

 PayMongo (Philippines): GCash, Maya, GrabPay, cards, 7-Eleven/billease.
   PAYMONGO_SECRET_KEY=sk_test_...      (dashboard.paymongo.com → Developers)
   PAYMONGO_WEBHOOK_SECRET=whsk_...     (created when you add the webhook below)
   Webhook URL to register: https://YOUR-DOMAIN/api/webhooks/paymongo  (event: checkout_session.payment.paid)
   PayMongo only charges in PHP, so PHP orders route here.

 Manual GCash (no business papers needed): buyers send money to your own GCash and type the
 reference number; you press "Confirm payment" in /admin after checking your GCash app.
   GCASH_NUMBER="0917 123 4567"
   GCASH_NAME="Juan D."               (as shown in GCash, e.g. first name + initial)
   GCASH_QR=/gcash-qr.png             (optional: save your GCash QR in /public under this name)
 PayMongo takes over GCash automatically once PAYMONGO_SECRET_KEY is set.

 Other regions: add Xendit (ID/MY/TH/VN), Xsolla or PayPal (global) the same way.
*/

const PAYMONGO_METHOD = { gcash: "gcash", maya: "paymaya", grabpay: "grab_pay", card: "card", "711": "seven_eleven" };

export function providerFor(order) {
  if (process.env.PAYMONGO_SECRET_KEY && order.currency === "PHP" && PAYMONGO_METHOD[order.method]) return "paymongo";
  if (process.env.GCASH_NUMBER && order.currency === "PHP" && order.method === "gcash") return "gcash_manual";
  if (process.env.PAYMENTS_LIVE === "1") return null; // never show the fake payment page to real buyers
  return "sandbox";
}

export const gcashAccount = () => ({ number: process.env.GCASH_NUMBER || "", name: process.env.GCASH_NAME || "", qr: process.env.GCASH_QR || "" });

export async function createPayment(order, origin) {
  const provider = providerFor(order);
  if (!provider) throw new Error("That payment method isn't available yet. Please pay with GCash in pesos (₱).");
  if (provider === "sandbox" || provider === "gcash_manual") return { provider, url: `/pay/${order.id}?t=${order.token}` };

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
