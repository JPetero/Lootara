export const metadata = { title: "Terms of Service | Lootara" };

const S = [
  ["Who we are", "Lootara is an independent online reseller of digital game currencies, top-ups, gift cards and subscription codes. We are not affiliated with, endorsed by, or sponsored by any game publisher or platform. All trademarks belong to their owners."],
  ["Your order", "You are responsible for entering the correct player ID, zone/server and region. Top-ups sent to a wrong ID entered by you cannot be reversed. Codes are region-locked by the publisher; buy the region that matches your account."],
  ["Delivery", "Most orders are delivered within minutes. Some orders may be held for a security review before delivery. If we cannot deliver, you will be refunded in full to your original payment method."],
  ["Refunds", "See our refund policy on the Help page. Revealed codes and completed top-ups are final, except where a code is invalid on arrival."],
  ["Prohibited use", "You may not use Lootara with stolen payment methods, to launder money, or to resell codes in breach of publisher terms. We may cancel orders and report fraud to the relevant authorities."],
  ["Publisher rules", "Your use of purchased items is governed by each game's own terms of service. We are not responsible for account actions taken by a publisher."],
  ["Liability", "To the extent permitted by law, our liability for any order is limited to the amount you paid for that order."],
  ["Changes", "We may update these terms. The version published on this page at the time of your order applies."],
];

export default function Terms() {
  return (
    <div className="wrap narrow page legal">
      <h1>Terms of Service</h1>
      <p className="muted small">Last updated: {new Date().toISOString().slice(0, 10)}. This is a starting template. Have it reviewed by a lawyer before launch.</p>
      {S.map(([h, p]) => (<section key={h}><h3>{h}</h3><p className="muted">{p}</p></section>))}
    </div>
  );
}
