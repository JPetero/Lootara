import { format } from "./currency";

/*
 Receipt emails via Resend (resend.com). Set in .env.local:
   RESEND_API_KEY=re_...
   EMAIL_FROM="GG Loot <orders@yourdomain.com>"   (domain must be verified in Resend)
   SITE_URL=https://yourdomain.com
 Without a key, receipts are only logged to the server console.
*/
export async function sendReceipt(order) {
  if (!order || order.status !== "delivered") return;
  const site = process.env.SITE_URL || "http://localhost:3100";
  const link = `${site}/order/${order.id}?t=${order.token}`;
  const rows = order.deliveries
    .map((d) => `<tr><td style="padding:8px 0">${esc(d.label)}</td><td style="padding:8px 0;text-align:right;font-family:monospace">${d.code ? "Code ready, open your order" : `Credited · ${esc(d.topupRef)}`}</td></tr>`)
    .join("");
  const html = `<div style="font-family:Inter,Arial,sans-serif;background:#07080d;color:#eef0f8;padding:32px">
    <div style="max-width:520px;margin:auto;background:#121521;border-radius:16px;padding:28px">
      <h2 style="margin:0 0 4px">Your loot is here ✓</h2>
      <p style="color:#8b90a7;margin:0 0 20px">Order ${order.id} · ${format(order.totalUsd, order.currency)}${order.pointsEarned ? ` · +${order.pointsEarned} Loot Points` : ""}</p>
      <table style="width:100%;border-collapse:collapse;color:#eef0f8">${rows}</table>
      <a href="${link}" style="display:inline-block;margin-top:20px;background:#7cf5c4;color:#04110c;padding:12px 22px;border-radius:999px;text-decoration:none;font-weight:600">View order & codes</a>
      <p style="color:#8b90a7;font-size:12px;margin-top:24px">Keep this link private. Anyone with it can see your codes.</p>
    </div></div>`;

  if (!process.env.RESEND_API_KEY) {
    console.log(`[email] (no RESEND_API_KEY) receipt for ${order.email}: ${link}`);
    return;
  }
  try {
    await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { authorization: `Bearer ${process.env.RESEND_API_KEY}`, "content-type": "application/json" },
      body: JSON.stringify({ from: process.env.EMAIL_FROM || "GG Loot <onboarding@resend.dev>", to: order.email, subject: `Your GG Loot order ${order.id}`, html }),
    });
  } catch (e) {
    console.error("[email] failed", e);
  }
}

export async function sendCodeEmail(email, code) {
  if (!process.env.RESEND_API_KEY) {
    console.log(`[email] (no RESEND_API_KEY) Loot Points code for ${email}: ${code}`);
    return;
  }
  await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { authorization: `Bearer ${process.env.RESEND_API_KEY}`, "content-type": "application/json" },
    body: JSON.stringify({
      from: process.env.EMAIL_FROM || "GG Loot <onboarding@resend.dev>", to: email, subject: `Your GG Loot code: ${code}`,
      html: `<div style="font-family:Arial,sans-serif;padding:24px"><p>Your code to use Loot Points:</p><p style="font-size:32px;letter-spacing:6px;font-weight:700">${code}</p><p style="color:#888">Expires in 10 minutes. If you didn't request this, ignore it.</p></div>`,
    }),
  }).catch((e) => console.error("[email] failed", e));
}

const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);

// Alerts the shop owner (ADMIN_EMAIL) that a paid order needs a manual top-up or review.
export async function notifyOwner(order) {
  const to = process.env.ADMIN_EMAIL;
  const site = process.env.SITE_URL || "http://localhost:3100";
  const what = order.lines.map((l) => `${l.qty}x ${l.label} · ${l.gameName} → ${Object.entries(l.fields).map(([k, v]) => `${k} ${v}`).join(", ") || l.region}`).join("\n");
  const subject = order.status === "verifying"
    ? `Check GCash: ₱${Number(order.totalLocal).toFixed(2)} ref ${order.gcashRef} (${order.id})`
    : `${order.status === "processing" ? "Top up now" : "Review needed"}: ${order.id} (${format(order.totalUsd, order.currency)})`;
  if (!to || !process.env.RESEND_API_KEY) {
    console.log(`[owner alert] ${subject}\n${what}`);
    return;
  }
  try {
    await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { authorization: `Bearer ${process.env.RESEND_API_KEY}`, "content-type": "application/json" },
      body: JSON.stringify({
        from: process.env.EMAIL_FROM || "GG Loot <onboarding@resend.dev>", to, subject,
        text: `${what}\n\nCustomer: ${order.email}\nOpen the queue: ${site}/admin`,
      }),
    });
  } catch (e) {
    console.error("[owner alert] failed", e);
  }
}
