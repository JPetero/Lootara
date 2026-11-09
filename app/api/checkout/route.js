import { createOrder } from "@/lib/orders";
import { createPayment } from "@/lib/payments";
import { getRates } from "@/lib/fx";
import { limited } from "@/lib/ratelimit";

// Creates the order, then the payment with the right provider, and returns where to send the customer.
export async function POST(req) {
  // Stops card-testing bots and order spam: 10 checkouts per IP per 10 minutes.
  if (limited("checkout", req, 10, 10 * 60 * 1000)) return Response.json({ error: "Too many orders in a short time. Please wait a few minutes." }, { status: 429 });
  try {
    const body = await req.json();
    await getRates(); // charge with the same rates the customer was shown
    const country = req.headers.get("x-vercel-ip-country") || req.headers.get("cf-ipcountry");
    const order = await createOrder({ ...body, country });
    const origin = process.env.SITE_URL || new URL(req.url).origin;
    const pay = await createPayment(order, origin);
    return Response.json({ id: order.id, redirect: pay.url });
  } catch (e) {
    return Response.json({ error: e.message }, { status: 400 });
  }
}
