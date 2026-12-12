# Aftershock

Aftershock is a Solana market contagion tool for post-mortem analysis of market shocks, SOL-adjusted correlation clusters, and next-hour aftershock behavior. It compares the **First Blast (T)** with the **Aftershock Wave (T+1h)** descriptively; it does not make hour-by-hour lead-lag or predictive claims.

## Getting started

Requires Node.js 20.9 or later.

```bash
npm install
cp .env.example .env.local
npm run dev
```

Set `COINGECKO_API_KEY` in `.env.local` for live data. The server calls CoinGecko Pro first (`x-cg-pro-api-key`) and falls back to the Demo API/header when needed. The dashboard resolves the deepest eligible Solana pool for 22 curated tokens and a SOL/USDC pool, requires pool liquidity above $20,000, and requests up to 336 hourly USD closes. Results are aligned on UTC hours and cached in memory and `.cache/seismograph.json` for 30 minutes. `.env.local` and the market cache are git-ignored.

If the key is missing or live requests fail, Aftershock serves a clearly marked, deterministic **DEMO SNAPSHOT** instead. It is not market data. The Alchemy key is reserved for future Solana RPC integrations.

All API keys and CoinGecko calls remain server-side in Route Handlers and server modules; no credentials are sent to the browser. The UI shows the exact refresh time in UTC and local time when available, SOL beta/R², raw and SOL-adjusted return modes, same-hour residual correlation clusters, drawdown-hour clusters, and selected-hour shock details.

## Observatory methodology

Returns are hourly log returns. The residual is token return minus its full-window OLS SOL beta times SOL return. The illustrative **Shock Magnitude** is `1 + 8 × (0.40 × D + 0.35 × B_T + 0.25 × B_T+1)`, where `D = min(max(-SOL return at T, 0) / 0.10, 1)` and each breadth `B` is the number of tokens with residual strictly below -2% divided by the number observed in that hour. The displayed value is rounded to one decimal; it ranges from 1 to 9, is not a physical earthquake magnitude, and is unavailable if either hour has no token observations. Tiers use the rounded value: minor below 3, moderate 3 to below 5, strong 5 to below 7, and severe 7 or above. The event list defaults to M 3.0 and above; "Show minor" also includes events with unavailable magnitude.

The ShakeMap shows tokens below -2% residual at T in the inner ring and tokens below -2% at T+1h in the second ring; tokens meeting both conditions appear once in the inner ring with a double outline. The outer ring shows tokens that breached neither threshold. Tokens missing either hour are listed separately, even if they qualify for a ring based on the hour available. Same-hour peer rankings use Pearson residual correlations across all available hours, not correlations inferred from one observation. The matrix's drawdown window is the worst 10% of SOL hours. The bulletin can be copied as Markdown, exported as JSON or a 1600 × 900 PNG, or printed as a standalone event card; demo data remains explicitly labeled.

```bash
npm run typecheck
npm test
npm run build
```
