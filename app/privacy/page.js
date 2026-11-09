export const metadata = { title: "Privacy Policy | Lootara" };

const S = [
  ["What we collect", "Your email address, the player IDs you enter, your order details, approximate country (to show prices in your currency), and basic technical data for fraud prevention."],
  ["What we don't collect", "We never see or store your full card number, GCash/Maya PIN or bank password. Payments are handled by licensed payment providers."],
  ["How we use it", "To deliver your order, send your receipt, provide support, prevent fraud, and meet legal obligations. We do not sell your data."],
  ["Who we share it with", "Payment providers (to process payment), our code/top-up distributors (only the player ID needed to deliver), and our email provider (to send receipts)."],
  ["Your rights", "You can ask us to access, correct or delete your data at any time by contacting support. Philippine customers are protected under the Data Privacy Act of 2012; EU/UK customers under the GDPR."],
  ["Storage", "On this device we store your cart, currency and display preferences in your browser only."],
];

export default function Privacy() {
  return (
    <div className="wrap narrow page legal">
      <h1>Privacy Policy</h1>
      <p className="muted small">Last updated: {new Date().toISOString().slice(0, 10)}. This is a starting template. Have it reviewed before launch.</p>
      {S.map(([h, p]) => (<section key={h}><h3>{h}</h3><p className="muted">{p}</p></section>))}
    </div>
  );
}
