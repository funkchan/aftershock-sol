# Aftershock

Aftershock is a Solana market contagion tool for post-mortem analysis of market shocks, SOL-adjusted correlation clusters, and next-hour aftershock behavior. It compares the **First Blast (T)** with the **Aftershock Wave (T+1h)** descriptively; it does not make hour-by-hour lead-lag or predictive claims.

## Live demo

https://aftershock.selfhosters.me

## How CoinGecko API is used

- `GET /api/v3/onchain/networks/solana/tokens/{token_address}/pools` finds eligible pools and their liquidity for each token.
- `GET /api/v3/onchain/networks/solana/pools/{pool_address}/ohlcv/hour` supplies hourly USD closes used to calculate SOL beta and residuals, detect shocks, build correlation clusters, and produce the bulletin.

The API key and requests stay server-side. Pool lookups are cached for 24 hours and the live seismograph for 30 minutes. HTTP 429 responses are retried using `Retry-After` or exponential backoff.

## How Solana is used

Aftershock analyzes Solana onchain pool data from CoinGecko Onchain (`solana` network) for 22 curated ecosystem tokens and the SOL/USDC pool.

## Screenshots

![Desktop overview](docs/screenshots/desktop.png)

Desktop overview.

![Full desktop dashboard](docs/screenshots/desktop-full.png)

Full desktop dashboard.

<img src="docs/screenshots/mobile.png" alt="Mobile dashboard" width="320">

Mobile dashboard.

## Getting started

Requires Node.js 20.9 or later.

```bash
npm install
cp .env.example .env.local
npm run dev
```

Set `COINGECKO_API_KEY` in `.env.local` for live data. `COINGECKO_PLAN=auto` (also the default when omitted or invalid) starts with the Demo API; `demo` or `pro` selects the initial tier explicitly. On a 401 or a 400 with error code 10010, the server retries on the other tier and remembers a successful tier for that key. The server resolves the deepest eligible Solana pool for 22 curated tokens and a SOL/USDC pool, requires pool liquidity above $20,000, and requests up to 336 hourly USD closes. Results are aligned on UTC hours; mint-to-pool lookups are cached for 24 hours and the live seismograph for 30 minutes. Caches use `.cache/` when writable and fall back to the operating system temporary directory. `.env.local` and the cache are git-ignored.

If the key is missing or a live refresh fails before any good live dataset exists, Aftershock serves a clearly marked, deterministic **DEMO SNAPSHOT** for up to two minutes. If a previous live dataset exists, it is retained and marked stale while live refresh retries.

All API keys and CoinGecko calls remain server-side in Route Handlers and server modules; no credentials are sent to the browser. HTTP 429 responses are retried with `Retry-After` or exponential backoff; refreshes have a 28-second deadline and the Demo plan is limited to two concurrent requests. Current in-progress hourly candles are excluded. OLS beta requires at least 48 aligned hourly returns per token and Pearson correlations require at least 10 shared hours.

The UI shows the exact refresh time in UTC and local time when available, SOL beta/R², raw and SOL-adjusted return modes, same-hour residual correlation clusters, drawdown-hour clusters, and selected-hour shock details.

For production, build the standalone server and copy its static assets:

```bash
npm run build
mkdir -p .next/standalone/.next
cp -R .next/static .next/standalone/.next/
node .next/standalone/server.js
```

Set runtime environment variables before starting the server. If you add a `public/` directory, copy it into `.next/standalone/public/` as well.

## Docker

Build the production image and pass runtime configuration from your local environment file. The container binds to localhost; run it behind a Cloudflare Tunnel instead of exposing port 3000 publicly:

```bash
docker build -t aftershock .
docker run -p 127.0.0.1:3000:3000 --init --restart unless-stopped --env-file .env.local aftershock
```

Docker's `--env-file` does not strip quotes or process `export`; use plain `KEY=VALUE` lines. Set `COINGECKO_API_KEY` for live data and optionally set `COINGECKO_PLAN` to `auto`, `demo`, or `pro`. The `/api/health` endpoint is used by the container health check. The container's cache is ephemeral unless backed by persistent storage.

## Attribution

Market pool and price data are provided by [CoinGecko API](https://www.coingecko.com/en/api). Aftershock is an independent analysis interface and is not affiliated with or endorsed by CoinGecko.

## Observatory methodology

Returns are hourly log returns. The residual is token return minus its full-window OLS SOL beta times SOL return. The illustrative **Shock Magnitude** is `1 + 8 × (0.40 × D + 0.35 × B_T + 0.25 × B_T+1)`, where `D = min(max(-SOL return at T, 0) / 0.10, 1)` and each breadth `B` is the number of tokens with residual strictly below -2% divided by the number observed in that hour. The displayed value is rounded to one decimal; it ranges from 1 to 9, is not a physical earthquake magnitude, and is unavailable if either hour has no token observations. Tiers use the rounded value: minor below 3, moderate 3 to below 5, strong 5 to below 7, and severe 7 or above. The event list defaults to M 3.0 and above; "Show minor" also includes events with unavailable magnitude.

The ShakeMap shows tokens below -2% residual at T in the inner ring and tokens below -2% at T+1h in the second ring; tokens meeting both conditions appear once in the inner ring with a double outline. The outer ring shows tokens that breached neither threshold. Tokens missing either hour are listed separately, even if they qualify for a ring based on the hour available. Same-hour peer rankings use Pearson residual correlations across all available hours, not correlations inferred from one observation. The matrix's drawdown window is the worst 10% of SOL hours. The bulletin can be copied as Markdown, exported as JSON or a 1600 × 900 PNG, or printed as a standalone event card; demo data remains explicitly labeled.

```bash
npm run typecheck
npm test
npm run build
```
