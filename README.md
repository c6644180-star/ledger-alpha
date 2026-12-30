# Ledger Alpha

A calm, mobile-first portfolio tracker for Indian equities (NSE/BSE) and mutual fund SIPs, with a **TradingView-exact 50 EMA crossover chart & local browser/PWA alerts**.

## Features

- **Portfolio & Ledger** — Unified view for NSE/BSE stocks and AMFI mutual funds with invested capital, unrealized P&L, allocation, recorded valuation snapshots, and explicit error rollback on failed saves.
- **Explicit AMFI Scheme Matching** — Manually added mutual funds are never silently rewritten; candidate AMFI matches are shown so you pick the exact scheme.
- **50 EMA Crossover Chart** — Interactive chart with completed candles only (at least 250 candles to settle), configurable EMA length (default `50`) and timeframe (`5m`, `15m`, `1h`, `1D`; default `1D`), and bullish/bearish crossover markers.
- **Local Crossover Alerts (PWA / Android Chrome)** — Checks completed candles after each bar closes while the app is open, plays a subtle chime, deduplicates crossovers, stores alert history, and uses a Service Worker (`public/sw.js`). **No Telegram, email, or push server. Alerts stop when the app is closed. Notifications only — no trades.**
- **Private Auth** — Supabase Email, Google, and X OAuth with row-level security (`supabase/schema.sql`), plus a local sample preview mode that never writes to your database.

## Market Data Sources

- **Stock quotes, symbol search, and OHLC candles**: **Yahoo Finance** via Vercel serverless functions in [`/api`](./api):
  - `/api/quote?symbol=RELIANCE` — NSE (`.NS`) then BSE (`.BO`) quote lookup (also supports explicit `.NS`, `.BO`, and indices like `^NSEI`)
  - `/api/search?q=RELIANCE` — NSE/BSE ticker search
  - `/api/candles?symbol=RELIANCE&interval=1D` — OHLC candles (`5m`, `15m`, `1h`, `1D`) with enough history for EMA settlement (≥250 candles)
- **Mutual fund NAVs & scheme search**: **AMFI via MFAPI** (`https://api.mfapi.in`).

> **Note:** Twelve Data is no longer used. You do **not** need `VITE_TWELVE_DATA_API_KEY`.

## Run Locally

1. Install dependencies:
   ```bash
   npm install
   ```
2. Copy `.env.example` to `.env.local` and fill in your Supabase URL & anon key (optional — without them, the app opens in read-only sample preview mode):
   ```bash
   cp .env.example .env.local
   ```
3. *(First time only)* In Supabase SQL Editor, run [`supabase/schema.sql`](./supabase/schema.sql).
4. *(Optional OAuth)* In Supabase Authentication → Providers, enable Google and/or X (Twitter) and add your local (`http://localhost:5173`) and production URLs to Redirect URLs.
5. Start the dev server:
   ```bash
   npm run dev
   ```

### How local price lookup works

`vite.config.js` includes a lightweight dev middleware plugin that mounts the exact same `/api/quote.js`, `/api/search.js`, and `/api/candles.js` handlers inside `npm run dev`. No extra CLI or API keys are required.

If you prefer testing with Vercel's runtime locally, you can also run `npx vercel dev`.

## Tests & Build

```bash
npm test        # Runs Node unit tests for EMA, completed candles, crossovers & holding IDs
npm run build   # Builds production bundle to dist/
```

## Production Setup (Vercel)

1. Push to GitHub and import the repo in Vercel.
2. Add environment variables in Vercel → Project Settings → Environment Variables:
   - `VITE_SUPABASE_URL`
   - `VITE_SUPABASE_ANON_KEY`
3. Deploy. Vercel automatically serves `/api/quote.js`, `/api/search.js`, and `/api/candles.js` alongside the built Vite app.
4. Add your production domain to Supabase Authentication → URL Configuration (Site URL and Redirect URLs).

## Setup from a Phone (Android Chrome)

1. Open your deployed HTTPS URL in **Chrome on Android**.
2. Tap the **⋮** menu → **Add to Home screen** / **Install app** to install Ledger Alpha as a PWA.
3. Open the installed app, sign in (or tap **Explore sample portfolio**), and tap the **Alerts** tab in the bottom bar.
4. Choose your **Timeframe** (default `1D`) and **EMA length** (default `50`), add NSE/BSE stocks to watch, and tap **Enable alerts** → **Allow** when Chrome asks for notification permission.
5. Tap **Send test** to confirm notification delivery with sound/vibration.
6. Keep in mind: **alerts only run while Ledger Alpha is open** in your browser/app and stop when it is closed.
