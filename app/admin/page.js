"use client";
import { useEffect, useState } from "react";
import { GAMES } from "@/lib/catalog";
import { format } from "@/lib/currency";

function PromoAdmin({ promos, call, reload, pointsOutstanding }) {
  const [f, setF] = useState({ code: "", percent: 5, maxUses: "", minUsd: "" });
  const [err, setErr] = useState("");
  const save = async (p) => { try { await call("POST", { action: "savePromo", ...p }); setErr(""); setF({ code: "", percent: 5, maxUses: "", minUsd: "" }); reload(); } catch (e) { setErr(e.message); } };
  return (
    <section className="card">
      <div className="row-between"><h3>Promo codes</h3><span className="small muted">Loot Points owed to customers: {format(pointsOutstanding / 100, "USD")}</span></div>
      <div className="field-row">
        <input placeholder="CODE (e.g. WELCOME5)" value={f.code} onChange={(e) => setF({ ...f, code: e.target.value.toUpperCase() })} />
        <input type="number" min="1" max="50" placeholder="% off" value={f.percent} onChange={(e) => setF({ ...f, percent: e.target.value })} />
        <input type="number" min="0" placeholder="Max uses (0 = unlimited)" value={f.maxUses} onChange={(e) => setF({ ...f, maxUses: e.target.value })} />
        <input type="number" min="0" placeholder="Min order $" value={f.minUsd} onChange={(e) => setF({ ...f, minUsd: e.target.value })} />
        <button className="btn primary" onClick={() => save(f)}>Save</button>
      </div>
      {err && <p className="err">{err}</p>}
      {promos.length > 0 && (
        <table className="table">
          <thead><tr><th>Code</th><th>Off</th><th>Used</th><th>Min</th><th>Status</th><th /></tr></thead>
          <tbody>{promos.map((p) => (
            <tr key={p.code}><td><code>{p.code}</code></td><td>{p.percent}%</td><td>{p.uses}{p.maxUses ? ` / ${p.maxUses}` : ""}</td><td>{p.minUsd ? `$${p.minUsd}` : "-"}</td>
              <td><span className={`pill ${p.active ? "delivered" : ""}`}>{p.active ? "active" : "off"}</span></td>
              <td><button className="btn ghost sm" onClick={() => save({ ...p, active: !p.active })}>{p.active ? "Disable" : "Enable"}</button></td></tr>
          ))}</tbody>
        </table>
      )}
    </section>
  );
}

export default function Admin() {
  const [key, setKey] = useState("");
  const [data, setData] = useState(null);
  const [err, setErr] = useState("");
  const [sku, setSku] = useState(GAMES.find((g) => g.delivery === "code").items[0].sku);
  const [region, setRegion] = useState("Global");
  const [codes, setCodes] = useState("");
  const [msg, setMsg] = useState("");

  const call = async (method, body) => {
    const r = await fetch("/api/admin", { method, headers: { "x-admin-key": key, "content-type": "application/json" }, body: body && JSON.stringify(body) });
    const j = await r.json();
    if (!r.ok) throw new Error(j.error);
    return j;
  };
  const load = async () => { try { setData(await call("GET")); setErr(""); try { sessionStorage.setItem("lk", key); } catch {} } catch (e) { setErr(e.message); } };
  useEffect(() => { try { const k = sessionStorage.getItem("lk"); if (k) setKey(k); } catch {} }, []);

  const game = GAMES.find((g) => g.items.some((i) => i.sku === sku));

  if (!data) return (
    <form className="wrap narrow page" onSubmit={(e) => { e.preventDefault(); load(); }}>
      <h1>Admin</h1>
      <div className="inline-form"><input type="password" placeholder="Admin key" value={key} onChange={(e) => setKey(e.target.value)} /><button className="btn primary">Enter</button></div>
      {err && <p className="err">{err}</p>}
    </form>
  );

  return (
    <div className="wrap page admin">
      <div className="row-between"><h1>Dashboard</h1><button className="btn ghost" onClick={load}>Refresh</button></div>
      <div className="stats">
        <div className="card"><span className="muted small">Revenue</span><div className="big">{format(data.stats.revenueUsd, "USD")}</div></div>
        <div className="card"><span className="muted small">Orders</span><div className="big">{data.stats.orders}</div></div>
        <div className="card"><span className="muted small">Customers</span><div className="big">{data.stats.customers}</div></div>
        <div className="card"><span className="muted small">Needs review</span><div className="big accent">{data.stats.review}</div></div>
      </div>

      <PromoAdmin promos={data.promos} call={call} reload={load} pointsOutstanding={data.pointsOutstanding} />

      <section className="card">
        <h3>Game availability</h3>
        <p className="small muted">Pause any game you don't have a supplier or stock for yet. Paused games show "Coming soon" and can't be bought.</p>
        <div className="avail-grid">
          {GAMES.map((g) => {
            const off = data.paused.includes(g.slug);
            return (
              <label key={g.slug} className={`avail ${off ? "off" : ""}`}>
                <input type="checkbox" checked={!off} onChange={async () => { await call("POST", { action: "setPaused", slug: g.slug, paused: !off }); load(); }} />
                <span>{g.name}</span>
              </label>
            );
          })}
        </div>
        <p className="small muted">{GAMES.length - data.paused.length} of {GAMES.length} on sale</p>
      </section>

      <section className="card">
        <h3>Upload code stock</h3>
        <p className="small muted">Paste one code per line. Stock is used first. When it runs out, orders go to the distributor API.</p>
        <div className="field-row">
          <select value={sku} onChange={(e) => { setSku(e.target.value); setRegion(GAMES.find((g) => g.items.some((i) => i.sku === e.target.value)).regions[0]); }}>
            {GAMES.filter((g) => g.delivery === "code").map((g) => (
              <optgroup key={g.slug} label={g.name}>{g.items.map((i) => <option key={i.sku} value={i.sku}>{i.label}</option>)}</optgroup>
            ))}
          </select>
          <select value={region} onChange={(e) => setRegion(e.target.value)}>{game.regions.map((r) => <option key={r}>{r}</option>)}</select>
        </div>
        <textarea rows={4} value={codes} onChange={(e) => setCodes(e.target.value)} placeholder={"XXXX-XXXX-XXXX\nYYYY-YYYY-YYYY"} />
        <button className="btn primary" onClick={async () => { const r = await call("POST", { action: "addCodes", sku, region, codes }); setMsg(`Added ${r.added} codes`); setCodes(""); load(); }}>Add codes</button>
        {msg && <span className="accent small"> {msg}</span>}
        <div className="small muted" style={{ marginTop: 12 }}>
          In stock: {Object.entries(data.stock).map(([k, n]) => `${k.replace("|", " · ")}: ${n}`).join(" | ") || "none"}
        </div>
      </section>

      <section className="card">
        <h3>Recent orders</h3>
        <table className="table">
          <thead><tr><th>Order</th><th>Email</th><th>Items</th><th>Pay</th><th>Total</th><th>Status</th><th /></tr></thead>
          <tbody>
            {data.orders.map((o) => (
              <tr key={o.id}>
                <td><code>{o.id}</code></td><td>{o.email}</td>
                <td className="small">{o.lines.map((l) => `${l.qty}× ${l.label}`).join(", ")}</td>
                <td>{o.method}</td><td>{format(o.totalUsd, o.currency)}</td>
                <td><span className={`pill ${o.status}`}>{o.status}</span></td>
                <td>{o.status === "review" && <button className="btn primary sm" onClick={async () => { await call("POST", { action: "approve", id: o.id }); load(); }}>Approve</button>}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>
    </div>
  );
}
