import "./globals.css";
import { headers } from "next/headers";
import { StoreProvider } from "@/components/Store";
import Header from "@/components/Header";
import { COUNTRY_CURRENCY } from "@/lib/currency";
import { getRates } from "@/lib/fx";
import Link from "next/link";

export const metadata = {
  title: "GG Loot: Game Top-ups & Gift Cards, Worldwide",
  description: "Instant top-ups for Mobile Legends, Genshin, Marvel Rivals and more. Roblox, V-Bucks, PSN, Xbox and Steam cards delivered in seconds.",
};

async function detectCurrency() {
  const h = await headers();
  let country = h.get("x-vercel-ip-country") || h.get("cf-ipcountry");
  if (!country) {
    const m = (h.get("accept-language") || "").match(/[a-z]{2}-([A-Z]{2})/);
    country = m?.[1];
  }
  return COUNTRY_CURRENCY[country] || "USD";
}

export default async function RootLayout({ children }) {
  const currency = await detectCurrency();
  const rates = await getRates();
  return (
    <html lang="en">
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link href="https://fonts.googleapis.com/css2?family=Space+Grotesk:wght@500;600;700&family=Inter:wght@400;500;600&display=swap" rel="stylesheet" />
      </head>
      <body>
        <StoreProvider initialCurrency={currency} rates={rates}>
          <Header />
          <main>{children}</main>
          <footer className="footer">
            <div className="wrap footer-grid">
              <div>
                <div className="logo"><span className="logo-mark">◆</span> <span><span className="accent">GG</span> Loot</span></div>
                <p className="muted">Game credits for every player, everywhere. Instant delivery, fair prices, local payments.</p>
              </div>
              <div>
                <h4>Shop</h4>
                <Link href="/game/mobile-legends">Mobile Legends</Link>
                <Link href="/game/roblox">Roblox</Link>
                <Link href="/game/fortnite">Fortnite</Link>
                <Link href="/game/psn">PlayStation</Link>
              </div>
              <div>
                <h4>Support</h4>
                <Link href="/orders">Track order</Link>
                <Link href="/help">Help & FAQ</Link>
                <Link href="/help#refunds">Refund policy</Link>
                <Link href="/terms">Terms of Service</Link>
                <Link href="/privacy">Privacy Policy</Link>
              </div>
            </div>
            <div className="wrap footer-legal muted small">
              © {new Date().getFullYear()} GG Loot. All product names and trademarks belong to their respective owners. GG Loot is an independent reseller and is not affiliated with any game publisher.
            </div>
          </footer>
        </StoreProvider>
      </body>
    </html>
  );
}
