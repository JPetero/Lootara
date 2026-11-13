"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { useStore } from "./Store";
import { CURRENCIES } from "@/lib/currency";
import CartDrawer from "./CartDrawer";
import ThemeMenu from "./ThemeMenu";

export default function Header() {
  const { currency, setCurrency, count, setCartOpen } = useStore();
  const [scrolled, setScrolled] = useState(false);
  const [bump, setBump] = useState(false);

  useEffect(() => {
    const on = () => setScrolled(window.scrollY > 10);
    on();
    window.addEventListener("scroll", on, { passive: true });
    return () => window.removeEventListener("scroll", on);
  }, []);

  useEffect(() => {
    if (!count) return;
    setBump(true);
    const t = setTimeout(() => setBump(false), 400);
    return () => clearTimeout(t);
  }, [count]);

  return (
    <>
      <header className={`header ${scrolled ? "scrolled" : ""}`}>
        <div className="wrap header-row">
          <Link href="/" className="logo">
            <span className="logo-mark">◆</span> <span><span className="accent">GG</span> Loot</span>
          </Link>
          <nav className="nav">
            <Link href="/#shop">Shop</Link>
            <Link href="/orders">My Orders</Link>
            <Link href="/help">Help</Link>
          </nav>
          <div className="header-actions">
            <select aria-label="Currency" className="cur-select" value={currency} onChange={(e) => setCurrency(e.target.value)}>
              {Object.keys(CURRENCIES).map((c) => (
                <option key={c} value={c}>{CURRENCIES[c].symbol} {c}</option>
              ))}
            </select>
            <ThemeMenu />
            <button className={`cart-btn ${bump ? "bump" : ""}`} onClick={() => setCartOpen(true)} aria-label="Open cart">
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M6 6h15l-1.5 9h-12z"/><path d="M6 6 5 2H2"/><circle cx="9" cy="20" r="1.5"/><circle cx="18" cy="20" r="1.5"/></svg>
              {count > 0 && <span className="cart-count">{count}</span>}
            </button>
          </div>
        </div>
      </header>
      <CartDrawer />
    </>
  );
}
