# Ledger Alpha

A premium, responsive portfolio ledger for Indian stocks and mutual funds. Track opening holdings and record BUY, SELL, SIP instalment and DIVIDEND events. The dashboard calculates weighted-average cost, remaining cost basis, realised profit/loss and unrealised profit/loss. It is a record-keeping and research interface, not a broker or order-execution system.

## Run locally

1. Install Node.js 20 or newer.
2. Install dependencies: `npm install`.
3. Copy `.env.example` to `.env.local` and add your Supabase project URL and anon key if you want account login and cloud persistence.
4. In the Supabase SQL editor, run the complete `supabase/schema.sql` file. This creates the required tables and updates the transaction foreign key so deleting a holding does not erase its audit history.
5. Start the Vite website: `npm run dev`.
6. Open the local URL printed by Vite (usually `http://localhost:5173`).

Without Supabase credentials, the interface can be previewed locally; account login and cloud persistence are unavailable. Local Vite mode does not execute the Vercel `/api` functions, so exchange search and stock quote refresh are available after deployment or when running with the Vercel development runtime.

## Tests and production build

- `npm test` — run the transaction-accounting unit tests.
- `npm run build` — create the production website in `dist/`.

## Deploy the website

1. Push this repository to GitHub.
2. In Vercel, import `c6644180-star/ledger-alpha`.
3. Keep the Vite build settings: build command `npm run build`, output directory `dist`.
4. Add `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` in the Vercel project environment if cloud accounts are required.
5. Deploy. Vercel will also host the functions in `api/` for stock search and quote requests.
6. If using Supabase Auth, add the deployed domain to Supabase's allowed redirect URLs and configure only the sign-in providers you actually use.

## Data and accounting notes

- Existing holding quantities and average costs are treated as opening balances. New transactions are applied on top of those balances; this avoids forcing an unsafe historical migration.
- BUY and SIP add units and fees to cost basis. SELL reduces units at the current weighted-average cost and records realised P/L after charges. DIVIDEND records the cash amount as realised income.
- Transaction history is retained if a holding is deleted; the instrument link becomes an archived reference.
- The current quote adapter tries Yahoo Finance NSE and BSE symbols through the server-side `api/quote.js` function. Quote availability and accuracy depend on the upstream source. Verify values against your broker or official exchange/fund statements.
- Mutual-fund NAV lookup uses MFAPI. Treat quotes as indicative and verify them against official fund-house/AMFI records.
- Do not put service-role keys or other secrets in `VITE_*` variables. Only the Supabase anon/public key belongs in the browser.
