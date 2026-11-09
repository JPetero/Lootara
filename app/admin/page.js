"use client";
import { useEffect, useState } from "react";
import { GAMES } from "@/lib/catalog";
import { format } from "@/lib/currency";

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
