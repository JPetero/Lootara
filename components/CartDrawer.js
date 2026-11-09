"use client";
import Link from "next/link";
import { useStore } from "./Store";

export default function CartDrawer() {
  const { cart, setCart, cartOpen, setCartOpen, price, totalUsd } = useStore();
  const setQty = (i, q) => setCart((c) => (q <= 0 ? c.filter((_, j) => j !== i) : c.map((l, j) => (j === i ? { ...l, qty: Math.min(10, q) } : l))));

  return (
    <>
      <div className={`scrim ${cartOpen ? "open" : ""}`} onClick={() => setCartOpen(false)} />
      <aside className={`drawer ${cartOpen ? "open" : ""}`} aria-hidden={!cartOpen}>
        <div className="drawer-head">
          <h3>Your Cart</h3>
          <button className="icon-btn" onClick={() => setCartOpen(false)} aria-label="Close">✕</button>
        </div>
        {cart.length === 0 ? (
          <div className="empty">
            <div className="empty-icon">◇</div>
            <p>Your cart is empty.</p>
            <button className="btn ghost" onClick={() => setCartOpen(false)}>Keep browsing</button>
          </div>
        ) : (
          <>
            <ul className="drawer-list">
              {cart.map((l, i) => (
                <li key={i} className="drawer-item" style={{ animationDelay: `${i * 40}ms` }}>
                  <div className="di-swatch" style={{ background: `linear-gradient(135deg, hsl(${l.hue[0]} 85% 55%), hsl(${l.hue[1]} 80% 45%))` }}>{l.short}</div>
                  <div className="di-body">
                    <strong>{l.label}</strong>
                    <span className="muted">{l.gameName} · {l.region}</span>
                    {Object.values(l.fields || {}).length > 0 && <span className="muted small">→ {Object.values(l.fields).join(" / ")}</span>}
                    <div className="qty">
                      <button onClick={() => setQty(i, l.qty - 1)}>−</button>
                      <span>{l.qty}</span>
                      <button onClick={() => setQty(i, l.qty + 1)}>+</button>
                    </div>
                  </div>
                  <strong>{price(l.price * l.qty)}</strong>
                </li>
              ))}
            </ul>
            <div className="drawer-foot">
              <div className="row-between"><span>Total</span><strong className="big">{price(totalUsd)}</strong></div>
              <Link href="/checkout" className="btn primary full" onClick={() => setCartOpen(false)}>Checkout →</Link>
            </div>
          </>
        )}
      </aside>
    </>
  );
}
