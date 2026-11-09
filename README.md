# Lootara: game top-ups & gift cards, worldwide

Run: `npm run dev`, then open http://localhost:3100. Admin is at `/admin` (key: the `ADMIN_KEY` env var, default `lootara-admin`. **Change it before going live.**)

## How it works
- `lib/catalog.js`: every game, amount and price (USD). Edit prices here.
- `lib/currency.js`: 14 currencies, which are detected from the visitor's country, plus the local payment methods for each currency.
- `lib/orders.js`: order flow, fraud hold, and delivery. Uploaded code stock is used first; when it runs out, the order goes to the distributor adapter.
- `/admin`: revenue stats, approve held orders, paste in code stock.

## Going live checklist
1. **Distributor accounts.** Reloadly (worldwide gift cards and top-ups). Moogold, Smile.one or UniPin (MLBB, Free Fire, Genshin top-ups in SEA). Replace `distributorBuyCode` and `distributorTopup` in `lib/orders.js`.
2. **Payments.** PayMongo is already built (`lib/payments.js` and `/api/webhooks/paymongo`). Add `PAYMONGO_SECRET_KEY` and `PAYMONGO_WEBHOOK_SECRET` to `.env.local`, then register the webhook for `checkout_session.payment.paid`. PHP orders paid by GCash, Maya, GrabPay, card or 7-Eleven then go to PayMongo. Everything else stays in the sandbox until you add Xendit (other SEA countries) or Xsolla/PayPal (global) the same way. Set `PAYMENTS_LIVE=1` in production.
3. **Email receipts.** Already built (`lib/email.js`). Add `RESEND_API_KEY` and `EMAIL_FROM` with a verified domain.
4. **Database.** Create a free MongoDB Atlas cluster and set `MONGODB_URI` (and optionally `MONGODB_DB`). Without it the store uses `.data/db.json`, which does not survive on Vercel. In Atlas, allow access from anywhere (0.0.0.0/0) for Vercel.
5. **Business.** Register a business (DTI/SEC in PH). Most distributors and payment providers require one. Have a lawyer review the template `/terms` and `/privacy` pages.
6. **Hosting.** Deploy to Vercel. Visitor country detection works there automatically.
