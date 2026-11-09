"use client";
import { useState } from "react";
import Link from "next/link";

export default function Orders() {
  const [email, setEmail] = useState("");
  const [list, setList] = useState(null);
  const look = async (e) => {
    e.preventDefault();
    setList(await (await fetch(`/api/orders?email=${encodeURIComponent(email)}`)).json());
  };
  return (
    <div className="wrap narrow page">
      <h1>My orders</h1>
      <p className="muted">Enter the email you checked out with. To view codes, open the link in your receipt email.</p>
      <form className="inline-form" onSubmit={look}>
        <input type="email" required placeholder="you@example.com" value={email} onChange={(e) => setEmail(e.target.value)} />
        <button className="btn primary">Find orders</button>
      </form>
      {list && (list.length === 0 ? <p className="muted">No orders found.</p> : (
        <ul className="order-list">
          {list.map((o) => (
            <li key={o.id} className="card">
              <div className="row-between"><code>{o.id}</code><span className={`pill ${o.status}`}>{o.status}</span></div>
              {o.items.map((x) => <div key={x} className="small">{x}</div>)}
              <div className="row-between small muted"><span>{new Date(o.createdAt).toLocaleString()}</span><span>{o.currency} {o.totalLocal}</span></div>
              <div className="again">{o.again.map((a) => <Link key={a.game} href={`/game/${a.game}?sku=${a.sku}`} className="btn ghost sm">↻ Buy {a.name} again</Link>)}</div>
            </li>
          ))}
        </ul>
      ))}
    </div>
  );
}
