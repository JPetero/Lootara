// Original generated cover art per product (no third-party logos/trademarked art).
// Replace with licensed artwork from the distributor/publisher partner kits when available.

// Simple original icons chosen by currency type
const ICONS = {
  gem: <path d="M12 2 4 9l8 13 8-13z M4 9h16 M9 9l3-7 3 7-3 13z" />,
  coin: <><circle cx="12" cy="12" r="9" /><circle cx="12" cy="12" r="5.5" /><path d="M12 8.5v7" /></>,
  bolt: <path d="M13 2 4 14h7l-1 8 9-12h-7z" />,
  star: <path d="m12 2 3 6.5 7 .8-5.2 4.8 1.4 7L12 17.6 5.8 21l1.4-7L2 9.3l7-.8z" />,
  card: <><rect x="2" y="5" width="20" height="14" rx="3" /><path d="M2 10h20 M6 15h4" /></>,
  hex: <path d="m12 2 8.7 5v10L12 22l-8.7-5V7z M12 8l4 2.3v4.6L12 17l-4-2.1v-4.6z" />,
};
const ICON_FOR = { Diamonds: "gem", Robux: "coin", "V-Bucks": "bolt", Lattice: "hex", "Genesis Crystals": "star", VP: "bolt", UC: "coin", "Oneiric Shards": "star", Wallet: "card",
  CP: "bolt", Tokens: "coin", Monochrome: "hex", Lunite: "star", Gems: "gem", Golds: "coin", "Delta Coins": "hex", "Apex Coins": "coin", RP: "hex", "FC Points": "star", Minecoins: "coin",
  "PokéCoins": "coin", "Aeos Gems": "gem", Bonds: "card", Echoes: "star", Candles: "star", "Eggy Coins": "coin", Stellarite: "star",
  "Frost Stars": "star", Platinum: "hex", Coins: "coin", "R6 Credits": "hex", "G-Coin": "coin", "Wild Cores": "hex", "Essence Stones": "gem", "Clear Drops": "star", "Originite Prime": "hex", RC: "coin", Candies: "coin", Rubies: "gem", Biocaps: "hex", Cash: "coin", NC: "coin", "Empire Coins": "coin", "Flame Elementium": "star", Crowns: "coin", Atoms: "hex", Pearls: "gem", ZP: "bolt" };

export default function Cover({ game, size = "card" }) {
  const [a, b] = game.hue;
  const icon = ICONS[ICON_FOR[game.currency] || "gem"];
  return (
    <div
      className={`cover cover-${size}`}
      style={{ "--a": `hsl(${a} 85% 55%)`, "--b": `hsl(${b} 80% 45%)`, "--c": `hsl(${a} 70% 12%)` }}
    >
      <div className="cover-orb o1" />
      <div className="cover-orb o2" />
      <div className="cover-grid" />
      <svg className="cover-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.1" strokeLinejoin="round" aria-hidden>
        {icon}
      </svg>
      <span className="cover-mono">{game.short}</span>
      <span className="cover-cur">{game.currency === "Wallet" ? "Gift Card" : game.currency}</span>
    </div>
  );
}
