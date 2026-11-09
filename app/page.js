import { GAMES, CATEGORIES } from "@/lib/catalog";
import Rack from "@/components/Rack";
import { pausedSet } from "@/lib/availability";
import Hero from "@/components/Hero";
import Reveal from "@/components/Reveal";

const TRUST = [
  ["⚡", "Instant delivery", "Most orders arrive in under 30 seconds"],
  ["🌏", "Pay your way", "GCash, Maya, cards, PayPal, crypto and more"],
  ["🛡", "Official codes", "Sourced only from authorized distributors"],
  ["💬", "24/7 help", "Real humans if anything goes wrong"],
];

const STEPS = [
  ["01", "Pick your game", "Choose from top-ups, gift cards and platform credits."],
  ["02", "Enter your ID", "Paste your player ID, or skip it for gift cards."],
  ["03", "Pay locally", "GCash, Maya, cards, PayPal and more, in your currency."],
  ["04", "Play", "Credits land in seconds. Codes appear on screen and in your inbox."],
];

export const dynamic = "force-dynamic";

export default async function Home() {
  const paused = await pausedSet();
  const games = GAMES.map(({ slug, name, short, currency, category, delivery, hue, tagline, from, hot, items, regions }) => ({
    slug, name, short, currency, category, delivery, hue, tagline, from, hot: hot && !paused.has(slug), regions, paused: paused.has(slug),
    preview: items.filter((i) => !i.isPass).slice(0, 4).map((i) => ({ label: i.label, price: i.price })),
  }));
  return (
    <>
      <Hero games={games.filter((g) => g.hot)} />
      <section className="trust wrap">
        {TRUST.map(([i, t, d], n) => (
          <Reveal key={t} delay={n * 80}>
            <div className="trust-item"><span className="trust-icon">{i}</span><div><strong>{t}</strong><p className="muted small">{d}</p></div></div>
          </Reveal>
        ))}
      </section>
      <section id="shop" className="wrap section">
        <Rack games={games} categories={CATEGORIES} />
      </section>
      <section className="wrap section how">
        <Reveal><span className="eyebrow">How it works</span><h2 className="h2">Four steps. About a minute.</h2></Reveal>
        <div className="how-grid">
          {STEPS.map(([n, t, d], i) => (
            <Reveal key={n} delay={i * 110}>
              <div className="how-step">
                <span className="how-n">{n}</span>
                <strong>{t}</strong>
                <p className="muted small">{d}</p>
              </div>
            </Reveal>
          ))}
        </div>
      </section>
    </>
  );
}
