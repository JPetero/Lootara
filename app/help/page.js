const FAQ = [
  ["How fast is delivery?", "Direct top-ups usually land in under a minute. Gift card codes appear on your order page right after payment and are emailed to you."],
  ["Which region should I pick?", "Gift cards like PSN, Valorant and Nintendo are region-locked. Pick the region your game account was created in. Mobile top-ups only need your player ID."],
  ["I entered the wrong player ID.", "Contact us immediately. If the top-up hasn't been processed we can cancel it, but delivered top-ups can't be reversed by publishers."],
  ["Why is my order under review?", "To protect against stolen-card fraud, a first large gift card order on a new email gets a quick manual check. It's usually released within 15 minutes."],
  ["Which payment methods do you accept?", "It depends on your currency. For example, Philippines: GCash, Maya, GrabPay, 7-Eleven, cards, PayPal and crypto. Other countries get their own local options."],
];

export default function Help() {
  return (
    <div className="wrap narrow page">
      <h1>Help & FAQ</h1>
      {FAQ.map(([q, a]) => (
        <details key={q} className="faq"><summary>{q}</summary><p className="muted">{a}</p></details>
      ))}
      <h2 id="refunds">Refund policy</h2>
      <p className="muted">Unredeemed codes from an order that hasn't been revealed can be refunded within 7 days. Revealed codes and completed top-ups are final, unless the code is invalid on arrival, in which case we replace it or refund you in full.</p>
    </div>
  );
}
