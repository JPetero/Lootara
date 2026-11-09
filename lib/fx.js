import { CURRENCIES, setRates } from "./currency";

// Daily USD exchange rates from open.er-api.com (free, no key). Falls back to the
// built-in defaults in lib/currency.js if the request fails.
const DAY = 24 * 60 * 60 * 1000;
let cache = { rates: null, at: 0 };

export async function getRates() {
  if (!cache.rates || Date.now() - cache.at > DAY) {
    try {
      const res = await fetch("https://open.er-api.com/v6/latest/USD", { next: { revalidate: 86400 }, signal: AbortSignal.timeout(4000) });
      const j = await res.json();
      if (j.result === "success") {
        const rates = {};
        for (const code of Object.keys(CURRENCIES)) if (j.rates[code]) rates[code] = j.rates[code];
        cache = { rates, at: Date.now() };
      }
    } catch {
      cache.at = Date.now() - DAY + 10 * 60 * 1000; // retry in 10 minutes
    }
  }
  setRates(cache.rates || {});
  return cache.rates || {};
}
