"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import Cover from "./Cover";
import { flyToCart } from "./fly";
import { useStore } from "./Store";

export default function ProductView({ game, paused }) {
  const { price, add } = useStore();
  const router = useRouter();
  const [sku, setSku] = useState(game.items[Math.min(3, game.items.length - 1)].sku);
  const [region, setRegion] = useState(game.regions[0]);
  const [fields, setFields] = useState({});
  const [err, setErr] = useState("");
  const [who, setWho] = useState(null); // { name } | { error } | "loading"
  const ready = game.fields.length > 0 && game.fields.every((f) => String(fields[f.key] || "").trim());
  useEffect(() => {
    setWho(null);
    if (!ready || paused) return;
    const t = setTimeout(async () => {
      setWho("loading");
      try {
        const j = await (await fetch("/api/player", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ sku, fields }) })).json();
        setWho(j.supported === false ? null : j.name ? { name: j.name } : { error: j.error || "Player not found." });
      } catch { setWho(null); }
    }, 700);
    return () => clearTimeout(t);
  }, [JSON.stringify(fields), sku]); // eslint-disable-line
  const params = useSearchParams();
  useEffect(() => {
    const s = params.get("sku");
    if (s && game.items.some((i) => i.sku === s)) setSku(s);
    try { const saved = JSON.parse(localStorage.getItem(`lootara-ids-${game.slug}`) || "null"); if (saved) setFields(saved); } catch {}
    try {
      const recent = JSON.parse(localStorage.getItem("lootara-recent") || "[]").filter((s) => s !== game.slug);
      localStorage.setItem("lootara-recent", JSON.stringify([game.slug, ...recent].slice(0, 6)));
    } catch {}
  }, []); // eslint-disable-line
  const item = game.items.find((i) => i.sku === sku);
  const normal = game.items.filter((i) => !i.isPass);
  const best = game.unit === "card" || !normal[0]?.amount ? null : normal.reduce((b, i) => (i.amount / i.price > b.amount / b.price ? i : b), normal[0]);
  const popular = normal[Math.min(3, normal.length - 1)];

  const valid = () => {
    if (paused) { setErr(`${game.name} is coming soon. Check back shortly.`); return false; }
    for (const f of game.fields) if (!String(fields[f.key] || "").trim()) { setErr(`Enter your ${f.label}.`); return false; }
    for (const f of game.fields) if (f.pattern && !new RegExp(f.pattern).test(String(fields[f.key]).trim())) { setErr(`Check your ${f.label}${f.hint ? ` (${f.hint})` : ""}.`); return false; }
    setErr("");
    try { if (game.fields.length) localStorage.setItem(`lootara-ids-${game.slug}`, JSON.stringify(fields)); } catch {}
    return true;
  };

  const line = () => ({
    sku, label: item.label, price: item.price, region, fields,
    gameName: game.name, short: game.short, hue: game.hue,
  });

  return (
    <div className="pv">
      <div className="pv-bg" style={{ "--h": game.hue[0] }} />
      <div className="wrap">
        <nav className="crumbs small muted"><Link href="/">Home</Link> / <Link href="/#shop">Shop</Link> / {game.name}</nav>
        <div className="pv-grid">
          <aside className="pv-side">
            <Cover game={game} size="hero" />
            <h1>{game.name}</h1>
            <p className="muted">{game.tagline}</p>
            <ul className="pv-facts">
              <li><span>Delivery</span><b>{game.delivery === "topup" ? "Direct to account" : "Code on screen + email"}</b></li>
              <li><span>Speed</span><b>Usually &lt; 1 min</b></li>
              <li><span>Regions</span><b>{game.regions.join(", ")}</b></li>
            </ul>
          </aside>

          <div className="pv-main">
            {game.fields.length > 0 && (
              <section className="step">
                <h3><span className="step-n">1</span> Enter your account</h3>
                <div className="field-row">
                  {game.fields.map((f) => (
                    <label key={f.key} className="field">
                      <span>{f.label}</span>
                      <input value={fields[f.key] || ""} placeholder={f.placeholder} inputMode={f.text ? "text" : "numeric"}
                        onChange={(e) => setFields({ ...fields, [f.key]: e.target.value.replace(f.text ? /[^\p{L}\p{N} _#.-]/gu : /[^\w-]/g, "").slice(0, 40) })} />
                      {f.hint && <small className="muted">{f.hint}</small>}
                    </label>
                  ))}
                </div>
                {who === "loading" && <p className="small muted player-check">Checking player...</p>}
                {who?.name && <p className="small player-check ok">&#10003; Player: <b>{who.name}</b></p>}
                {who?.error && <p className="small player-check bad">{who.error}</p>}
                <p className="small muted">Find this in your in-game profile. Double-check it, because top-ups can't be reversed.</p>
              </section>
            )}

            {game.regions.length > 1 && (
              <section className="step">
                <h3><span className="step-n">{game.fields.length ? 2 : 1}</span> Region</h3>
                <div className="chips">
                  {game.regions.map((r) => (
                    <button key={r} className={`chip ${r === region ? "on" : ""}`} onClick={() => setRegion(r)}>{r}</button>
                  ))}
                </div>
                {game.delivery === "code" && <p className="small muted">Codes are region-locked. Choose the region of your {game.name} account.</p>}
              </section>
            )}

            <section className="step">
              <h3><span className="step-n">{1 + (game.fields.length ? 1 : 0) + (game.regions.length > 1 ? 1 : 0)}</span> Choose amount</h3>
              <div className="denoms">
                {game.items.map((it, i) => (
                  <button key={it.sku} className={`denom ${it.sku === sku ? "on" : ""} ${it.isPass ? "pass" : ""}`} style={{ animationDelay: `${i * 25}ms` }} onClick={() => setSku(it.sku)}>
                    {it === best && <span className="denom-tag best">Best value</span>}
                    {it === popular && it !== best && <span className="denom-tag">Popular</span>}
                    <span className="denom-gems" style={{ "--h": game.hue[0] }}>
                      {Array.from({ length: it.isPass ? 1 : Math.min(3, 1 + Math.floor((i / normal.length) * 3)) }, (_, k) => <span key={k} className="denom-gem" />)}
                    </span>
                    <span className="denom-label">{it.label}</span>
                    <span className="denom-price">{price(it.price)}</span>
                  </button>
                ))}
              </div>
            </section>

            {paused && <div className="notice">⏳ <b>{game.name} is coming soon.</b> We're finishing setup with our supplier. You can browse prices now.</div>}
            <div className="buybar">
              <div>
                <span className="muted small">{item.label}</span>
                <div className="big">{price(item.price)}</div>
              </div>
              {err && <span className="err">{err}</span>}
              <div className="buybar-actions">
                <button className="btn ghost" disabled={paused} onClick={() => {
                  if (!valid()) return;
                  flyToCart(document.querySelector(".denom.on"), game.hue[0]);
                  setTimeout(() => add(line()), 650);
                }}>Add to cart</button>
                <button className="btn primary" disabled={paused} onClick={() => { if (valid()) { add(line()); router.push("/checkout"); } }}>Buy now</button>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
