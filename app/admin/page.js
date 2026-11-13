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

function Routing({ data, call, reload }) {
  const topups = GAMES; // top-ups and code products
  const [slug, setSlug] = useState(topups[0].slug);
  const [draft, setDraft] = useState({});
  const [msg, setMsg] = useState("");
  const g = topups.find((x) => x.slug === slug);
  const val = (sku) => draft[sku] ?? data.routes[sku] ?? { supplier: "", product: "" };
  const set = (sku, patch) => setDraft({ ...draft, [sku]: { ...val(sku), ...patch } });
  const allTo = (supplier) => setDraft(Object.fromEntries(g.items.map((i) => [i.sku, { ...val(i.sku), supplier }])));
  const routed = topups.filter((t) => t.items.some((i) => data.routes[i.sku]?.supplier)).length;
  return (
    <section className="card">
      <div className="row-between"><h3>Supplier routing</h3><span className="small muted">{routed} of {topups.length} products routed</span></div>
      <p className="small muted">Pick where each top-up is bought. Product IDs come from your supplier dashboard
        (SEAGM: the <code>type_id</code>; Shop2Topup: the <code>sub_category_id</code>; Smile.one: <code>slug:productid</code>, e.g. <code>mobilelegends:13</code>; UniPin: <code>GAME_CODE:denomination_id</code>).
        In live mode, unrouted top-ups go to the manual queue; unrouted codes use your uploaded stock, else wait in Review.
        If a supplier is out of balance or stock, the top-up drops into the manual queue instead of failing.</p>
      <div className="supplier-row">
        {Object.entries(data.suppliers).filter(([k]) => k !== "manual").map(([k, s]) => (
          <span key={k} className="supplier-chip">
            <b>{s.label}</b> <span className={`pill ${s.configured ? "delivered" : ""}`}>{s.configured ? "keys set" : "no keys"}</span>
            <button className="btn ghost sm" onClick={async () => setMsg(`${s.label}: ${(await call("POST", { action: "testSupplier", supplier: k })).result}`)}>Test connection</button>
          </span>
        ))}
      </div>
      {msg && <p className="small accent">{msg}</p>}
      <div className="field-row">
        <select value={slug} onChange={(e) => { setSlug(e.target.value); setDraft({}); }}>
          {topups.map((t) => <option key={t.slug} value={t.slug}>{t.name} ({t.delivery === "code" ? "code" : "top-up"})</option>)}
        </select>
        <span className="small muted">Set all to:</span>
        {Object.entries(data.suppliers).map(([k, s]) => <button key={k} className="btn ghost sm" onClick={() => allTo(k)}>{s.label.split(" ")[0]}</button>)}
      </div>
      <table className="table">
        <thead><tr><th>Item</th><th>Supplier</th><th>Supplier product ID</th></tr></thead>
        <tbody>{g.items.map((i) => (
          <tr key={i.sku}>
            <td>{i.label}</td>
            <td><select value={val(i.sku).supplier} onChange={(e) => set(i.sku, { supplier: e.target.value })}>
              <option value="">Not routed</option>
              {Object.entries(data.suppliers).map(([k, s]) => <option key={k} value={k}>{s.label}</option>)}
            </select></td>
            <td><input value={val(i.sku).product} disabled={!["smile", "unipin", "s2t", "seagm"].includes(val(i.sku).supplier)} placeholder={{ unipin: "MLBBD_PH:123", s2t: "sub_category_id", seagm: "type_id" }[val(i.sku).supplier] || "mobilelegends:13"} onChange={(e) => set(i.sku, { product: e.target.value })} /></td>
          </tr>
        ))}</tbody>
      </table>
      <button className="btn primary" disabled={!Object.keys(draft).length} onClick={async () => { await call("POST", { action: "setRoutes", routes: draft }); setDraft({}); setMsg(`Saved routing for ${g.name}`); reload(); }}>Save {g.name}</button>
    </section>
  );
}

function PaymentQueue({ orders, call, reload }) {
  const queue = orders.filter((o) => o.status === "verifying");
  const [busy, setBusy] = useState("");
  if (!queue.length) return null;
  const act = async (body) => { setBusy(body.id); await call("POST", body); setBusy(""); reload(); };
  return (
    <section className="card queue pay-queue">
      <h3>GCash payments to confirm ({queue.length})</h3>
      <p className="small muted">Open your GCash app &rarr; Transactions. If you see the same amount and Ref No., press Confirm. The order is then delivered automatically.</p>
      {queue.map((o) => (
        <div key={o.id} className="queue-item">
          <div>
            <div><b className="big-ish">&#8369;{Number(o.totalLocal).toFixed(2)}</b> &middot; Ref <code className="copyable" title="Click to copy" onClick={() => navigator.clipboard?.writeText(o.gcashRef)}>{o.gcashRef}</code></div>
            <div className="small">{o.lines.map((l) => `${l.qty}x ${l.label} (${l.gameName})`).join(", ")}</div>
            <div className="small muted">{o.id} &middot; {o.email} &middot; {new Date(o.createdAt).toLocaleString()}</div>
          </div>
          <div className="queue-actions">
            <button className="btn primary sm" disabled={busy === o.id} onClick={() => act({ action: "confirmPayment", id: o.id })}>Confirm payment</button>
            <button className="btn ghost sm" disabled={busy === o.id} onClick={() => { const reason = prompt("Why? The customer will see this.", "We couldn't find your GCash payment."); if (reason !== null) act({ action: "rejectPayment", id: o.id, reason }); }}>Not received</button>
          </div>
        </div>
      ))}
    </section>
  );
}

function ManualQueue({ orders, call, reload }) {
  const queue = orders.filter((o) => o.status === "processing");
  const [notes, setNotes] = useState({});
  if (!queue.length) return null;
  return (
    <section className="card queue">
      <h3>To deliver by hand ({queue.length})</h3>
      <p className="small muted">Top these up on your supplier site, paste their transaction number, then press Delivered. The customer gets the receipt and points.</p>
      {queue.map((o) => (
        <div key={o.id} className="queue-item">
          <div>
            {o.lines.filter((l) => l.delivery === "topup").map((l, n) => (
              <div key={n}><b>{l.qty}x {l.label}</b> &middot; {l.gameName} &rarr; <code className="copyable" title="Click to copy" onClick={() => navigator.clipboard?.writeText(Object.values(l.fields).join(" "))}>{Object.entries(l.fields).map(([k, v]) => `${k}: ${v}`).join("  ")}</code> <span className="muted small">({l.region})</span></div>
            ))}
            <div className="small muted">{o.id} &middot; {o.email} &middot; {new Date(o.createdAt).toLocaleString()}</div>
          </div>
          <div className="queue-actions">
            <input placeholder="Supplier txn #" value={notes[o.id] || ""} onChange={(e) => setNotes({ ...notes, [o.id]: e.target.value })} />
            <button className="btn primary sm" onClick={async () => { await call("POST", { action: "completeManual", id: o.id, note: notes[o.id] }); reload(); }}>Delivered</button>
            <button className="btn ghost sm" title="Try the routed supplier again" onClick={async () => { await call("POST", { action: "approve", id: o.id }); reload(); }}>Retry API</button>
          </div>
        </div>
      ))}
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
        <div className="card"><span className="muted small">To deliver</span><div className="big accent">{data.stats.processing}</div></div>
        <div className="card"><span className="muted small">GCash to confirm</span><div className="big accent">{data.stats.verifying}</div></div>
      </div>

      <PaymentQueue orders={data.orders} call={call} reload={load} />
      <ManualQueue orders={data.orders} call={call} reload={load} />
      <Routing data={data} call={call} reload={load} />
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
