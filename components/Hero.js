"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import Cover from "./Cover";
import { useStore } from "./Store";

export default function Hero({ games }) {
  const [i, setI] = useState(0);
  const { price } = useStore();
  useEffect(() => {
    const t = setInterval(() => setI((x) => (x + 1) % games.length), 4200);
    return () => clearInterval(t);
  }, [games.length]);
  const g = games[i];

  return (
    <section className="hero">
      <div className="hero-glow" style={{ "--h": g.hue[0] }} />
      <div className="gems" aria-hidden>
        {Array.from({ length: 14 }, (_, k) => (
          <span key={k} style={{ "--x": `${(k * 37) % 100}%`, "--d": `${8 + (k % 5) * 2}s`, "--s": `${6 + (k % 4) * 4}px`, "--delay": `${-k * 1.3}s`, "--h": g.hue[k % 2] }} />
        ))}
      </div>
      <div className="wrap hero-grid">
        <div className="hero-copy">
          <span className="eyebrow">Top-ups · Gift cards · Worldwide</span>
          <h1>Level up in <span className="grad">seconds</span>,<br />from anywhere.</h1>
          <p className="lead">Diamonds, Robux, V-Bucks, Lattice and wallet cards for 150+ countries, priced in your currency and paid your way.</p>
          <div className="hero-cta">
            <Link href="#shop" className="btn primary">Browse games</Link>
            <Link href={`/game/${g.slug}`} className="btn ghost">Top up {g.name.split(":")[0]} →</Link>
          </div>
        </div>
        <div className="hero-stack">
          {games.map((x, j) => {
            const pos = (j - i + games.length) % games.length;
            return (
              <Link key={x.slug} href={`/game/${x.slug}`} className="hero-card" data-pos={pos} onMouseEnter={() => setI(j)}>
                <Cover game={x} size="hero" />
                <div className="hero-card-info">
                  <strong>{x.name}</strong>
                  <span>from {price(x.from)}</span>
                </div>
              </Link>
            );
          })}
          <div className="hero-dots">
            {games.map((x, j) => (
              <button key={x.slug} className={j === i ? "on" : ""} onClick={() => setI(j)} aria-label={x.name}><span key={i} /></button>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}
