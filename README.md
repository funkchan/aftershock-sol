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

```bash
npm run typecheck
npm test
npm run build
```
