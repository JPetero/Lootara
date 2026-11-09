import { createOrder } from "@/lib/orders";
import { createPayment } from "@/lib/payments";
import { getRates } from "@/lib/fx";

// Creates the order, then the payment with the right provider, and returns where to send the customer.
export async function POST(req) {
  try {
    const body = await req.json();
    await getRates(); // charge with the same rates the customer was shown
    const country = req.headers.get("x-vercel-ip-country") || req.headers.get("cf-ipcountry");
    const order = createOrder({ ...body, country });
    const origin = process.env.SITE_URL || new URL(req.url).origin;
    const pay = await createPayment(order, origin);
    return Response.json({ id: order.id, redirect: pay.url });
  } catch (e) {
    return Response.json({ error: e.message }, { status: 400 });
  }
}
