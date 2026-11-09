"use client";
import { createContext, useContext, useEffect, useState, useCallback } from "react";
import { format, CURRENCIES, setRates } from "@/lib/currency";

const Ctx = createContext(null);
export const useStore = () => useContext(Ctx);

export function StoreProvider({ initialCurrency, rates, children }) {
  setRates(rates);
  const [currency, setCurrencyState] = useState(initialCurrency);
  const [cart, setCart] = useState([]);
  const [cartOpen, setCartOpen] = useState(false);
  const [toast, setToast] = useState(null);

  useEffect(() => {
    try {
      const saved = JSON.parse(localStorage.getItem("lootara-cart") || "[]");
      if (Array.isArray(saved)) setCart(saved);
      const c = localStorage.getItem("lootara-currency");
      if (c && CURRENCIES[c]) setCurrencyState(c);
    } catch {}
  }, []);

  useEffect(() => {
    try { localStorage.setItem("lootara-cart", JSON.stringify(cart)); } catch {}
  }, [cart]);

  const setCurrency = (c) => {
    setCurrencyState(c);
    try { localStorage.setItem("lootara-currency", c); } catch {}
  };

  const add = useCallback((line) => {
    setCart((cur) => {
      const key = JSON.stringify([line.sku, line.region, line.fields]);
      const i = cur.findIndex((l) => JSON.stringify([l.sku, l.region, l.fields]) === key);
      if (i >= 0) return cur.map((l, j) => (j === i ? { ...l, qty: Math.min(10, l.qty + 1) } : l));
      return [...cur, { ...line, qty: 1 }];
    });
    setToast(`${line.label} added`);
    setTimeout(() => setToast(null), 1800);
  }, []);

  const value = {
    currency, setCurrency, cart, setCart, add, cartOpen, setCartOpen,
    price: (usd) => format(usd, currency),
    count: cart.reduce((s, l) => s + l.qty, 0),
    totalUsd: cart.reduce((s, l) => s + l.price * l.qty, 0),
  };

  return (
    <Ctx.Provider value={value}>
      {children}
      <div className={`toast ${toast ? "show" : ""}`}>✓ {toast}</div>
    </Ctx.Provider>
  );
}
