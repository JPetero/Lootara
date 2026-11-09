"use client";
import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import Cover from "./Cover";
import { useStore } from "./Store";

// The "wardrobe": a rack of product cards. Hovering one lifts it toward you,
// dims the rest, tilts with your cursor and slides up the details panel.
export default function Rack({ games, categories }) {
  const [cat, setCat] = useState("all");
  const [q, setQ] = useState("");
  const [animKey, setAnimKey] = useState(0);

  const shown = useMemo(
    () => games.filter((g) => (cat === "all" || g.category === cat) && (g.name + g.currency).toLowerCase().includes(q.toLowerCase())),
    [games, cat, q],
  );

  const [recent, setRecent] = useState([]);
  useEffect(() => {
    try {
      const slugs = JSON.parse(localStorage.getItem("lootara-recent") || "[]");
      setRecent(slugs.map((s) => {
        const g = games.find((x) => x.slug === s);
        if (!g || g.paused) return null;
        const ids = JSON.parse(localStorage.getItem(`lootara-ids-${s}`) || "null");
        return { ...g, id: ids ? Object.values(ids).filter(Boolean).join(" / ") : "" };
      }).filter(Boolean));
    } catch {}
  }, [games]);

  const pick = (c) => { setCat(c); setAnimKey((k) => k + 1); };

  return (
    <>
      <div className="rack-head">
        <div>
          <h2>Pick your game</h2>
          <p className="muted">Hover to preview prices. Click to top up.</p>
        </div>
        <input className="search" placeholder="Search games, cards, currencies…" value={q} onChange={(e) => { setQ(e.target.value); setAnimKey((k) => k + 1); }} />
      </div>
      {recent.length > 0 && (
        <div className="recent">
          <span className="muted small">Jump back in</span>
          {recent.map((g) => (
            <Link key={g.slug} href={`/game/${g.slug}`} className="recent-chip" style={{ "--h": g.hue[0] }}>
              <span className="recent-dot" />
              <span><b>{g.short || g.name}</b>{g.id && <small className="muted"> · {g.id}</small>}</span>
            </Link>
          ))}
        </div>
      )}
      <div className="tabs" role="tablist">
        {categories.map((c) => (
          <button key={c.id} role="tab" aria-selected={cat === c.id} className={`tab ${cat === c.id ? "on" : ""}`} onClick={() => pick(c.id)}>
            {c.label}
          </button>
        ))}
      </div>
      <div className="rack" key={animKey}>
        {shown.map((g, i) => <RackCard key={g.slug} g={g} i={i} />)}
        {shown.length === 0 && <p className="muted">Nothing found for “{q}”.</p>}
      </div>
    </>
  );
}

function RackCard({ g, i }) {
  const ref = useRef(null);
  const { price } = useStore();

  const move = (e) => {
    const el = ref.current;
    const r = el.getBoundingClientRect();
    const x = (e.clientX - r.left) / r.width - 0.5;
    const y = (e.clientY - r.top) / r.height - 0.5;
    el.style.setProperty("--rx", `${(-y * 8).toFixed(2)}deg`);
    el.style.setProperty("--ry", `${(x * 10).toFixed(2)}deg`);
    el.style.setProperty("--mx", `${(x + 0.5) * 100}%`);
    el.style.setProperty("--my", `${(y + 0.5) * 100}%`);
  };
  const leave = () => {
    ref.current.style.setProperty("--rx", "0deg");
    ref.current.style.setProperty("--ry", "0deg");
  };

  return (
    <Link href={`/game/${g.slug}`} ref={ref} className={`rcard ${g.paused ? "paused" : ""}`} style={{ animationDelay: `${i * 45}ms` }} onMouseMove={move} onMouseLeave={leave}>
      <div className="rcard-inner">
        <Cover game={g} />
        <div className="rcard-shine" />
        {g.hot && <span className="badge hot">Popular</span>}
        {g.paused && <span className="badge soon">Coming soon</span>}
        {!g.paused && <span className={`badge kind ${g.delivery}`}>{g.delivery === "topup" ? "Direct top-up" : "Instant code"}</span>}
        <div className="rcard-base">
          <strong>{g.name}</strong>
          <span className="muted small">from <b className="accent">{price(g.from)}</b></span>
        </div>
        <div className="rcard-details">
          <strong>{g.name}</strong>
          <p className="small">{g.tagline}</p>
          <ul>
            {g.preview.map((p) => (
              <li key={p.label}><span>{p.label}</span><b>{price(p.price)}</b></li>
            ))}
          </ul>
          <div className="row-between small">
            <span className="muted">{g.regions.length > 1 ? `${g.regions.length} regions` : g.regions[0]}</span>
            <span className="go">{g.paused ? "Coming soon" : "Shop now →"}</span>
          </div>
        </div>
      </div>
    </Link>
  );
}
