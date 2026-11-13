// Display currencies. Rates are USD -> X. In production, refresh daily from an FX API
// (e.g. openexchangerates.org) and store them; these are sensible defaults.
export const CURRENCIES = {
  USD: { rate: 1, symbol: "$", locale: "en-US", decimals: 2 },
  PHP: { rate: 57.5, symbol: "₱", locale: "en-PH", decimals: 2 },
  IDR: { rate: 16300, symbol: "Rp", locale: "id-ID", decimals: 0 },
  MYR: { rate: 4.25, symbol: "RM", locale: "ms-MY", decimals: 2 },
  SGD: { rate: 1.3, symbol: "S$", locale: "en-SG", decimals: 2 },
  THB: { rate: 33, symbol: "฿", locale: "th-TH", decimals: 0 },
  VND: { rate: 26000, symbol: "₫", locale: "vi-VN", decimals: 0 },
  INR: { rate: 88, symbol: "₹", locale: "en-IN", decimals: 0 },
  EUR: { rate: 0.86, symbol: "€", locale: "de-DE", decimals: 2 },
  GBP: { rate: 0.76, symbol: "£", locale: "en-GB", decimals: 2 },
  JPY: { rate: 152, symbol: "¥", locale: "ja-JP", decimals: 0 },
  BRL: { rate: 5.4, symbol: "R$", locale: "pt-BR", decimals: 2 },
  AUD: { rate: 1.53, symbol: "A$", locale: "en-AU", decimals: 2 },
  CAD: { rate: 1.4, symbol: "C$", locale: "en-CA", decimals: 2 },
};

export const COUNTRY_CURRENCY = {
  PH: "PHP", ID: "IDR", MY: "MYR", SG: "SGD", TH: "THB", VN: "VND", IN: "INR",
  GB: "GBP", JP: "JPY", BR: "BRL", AU: "AUD", CA: "CAD",
  DE: "EUR", FR: "EUR", ES: "EUR", IT: "EUR", NL: "EUR", IE: "EUR", PT: "EUR", FI: "EUR", AT: "EUR", BE: "EUR",
};

// Live rates (set on the server from lib/fx.js and handed to the browser), else defaults above.
let LIVE = {};
export function setRates(rates) {
  const ok = {};
  for (const [k, v] of Object.entries(rates || {})) {
    const d = CURRENCIES[k]?.rate;
    if (d && v > d * 0.5 && v < d * 1.5) ok[k] = v; // ignore obviously bad data
  }
  LIVE = ok;
}
export const rateOf = (code) => LIVE[code] ?? (CURRENCIES[code] || CURRENCIES.USD).rate;

export function convert(usd, code) {
  const c = CURRENCIES[code] || CURRENCIES.USD;
  const v = usd * rateOf(code);
  const f = 10 ** c.decimals;
  // Psychological rounding for low-decimal currencies keeps prices clean
  return c.decimals === 0 ? Math.ceil(v) : Math.round(v * f) / f;
}

export function format(usd, code) {
  const c = CURRENCIES[code] || CURRENCIES.USD;
  return new Intl.NumberFormat(c.locale, {
    style: "currency",
    currency: code in CURRENCIES ? code : "USD",
    maximumFractionDigits: c.decimals,
    minimumFractionDigits: c.decimals,
  }).format(convert(usd, code));
}

// Payment methods shown per currency. Each id maps to an adapter in lib/payments.js
export const PAYMENT_METHODS = {
  PHP: ["gcash", "maya", "grabpay", "711", "card", "paypal", "crypto"],
  IDR: ["qris", "ovo", "dana", "card", "crypto"],
  MYR: ["fpx", "tng", "grabpay", "card", "crypto"],
  SGD: ["paynow", "grabpay", "card", "paypal", "crypto"],
  THB: ["promptpay", "truemoney", "card", "crypto"],
  VND: ["momo", "card", "crypto"],
  INR: ["upi", "card", "crypto"],
  BRL: ["pix", "card", "crypto"],
  EUR: ["card", "paypal", "sofort", "crypto"],
  DEFAULT: ["card", "paypal", "applepay", "crypto"],
};

export const METHOD_LABELS = {
  gcash: "GCash", maya: "Maya", grabpay: "GrabPay", "711": "7-Eleven CLiQQ", card: "Credit / Debit Card",
  paypal: "PayPal", crypto: "Crypto (USDT/BTC)", qris: "QRIS", ovo: "OVO", dana: "DANA", fpx: "FPX Online Banking",
  tng: "Touch 'n Go", paynow: "PayNow", promptpay: "PromptPay", truemoney: "TrueMoney", momo: "MoMo",
  upi: "UPI", pix: "Pix", sofort: "Klarna / Sofort", applepay: "Apple Pay / Google Pay",
};

// NEXT_PUBLIC_PAY_METHODS="gcash" limits checkout to the methods you can actually take.
const ONLY = (process.env.NEXT_PUBLIC_PAY_METHODS || "").split(",").map((s) => s.trim()).filter(Boolean);
export function methodsFor(code) {
  const all = PAYMENT_METHODS[code] || PAYMENT_METHODS.DEFAULT;
  return ONLY.length ? all.filter((m) => ONLY.includes(m)) : all;
}
