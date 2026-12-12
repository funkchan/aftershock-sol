import "server-only";
import {
  analyzeContagion,
  getShockWaveAt,
  type ContagionAnalysis,
  type PriceCandle,
  type TokenDefinition,
} from "@/lib/contagion";
import {
  getCoinGeckoConcurrency,
  getHourlyPoolCloses,
  getSolanaTokenPools,
  type OnchainPool,
} from "@/lib/coingecko";
import { readServerCache, writeServerCache } from "@/lib/server-cache";

export const CACHE_TTL_MS = 30 * 60 * 1000;
const MIN_POOL_LIQUIDITY_USD = 20_000;
const HOUR_MS = 3_600_000;
const SOL_MINT = "So11111111111111111111111111111111111111112";
const USDC_MINT = "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v";

export interface CuratedToken extends TokenDefinition {
  mintCandidates: string[];
}

export const curatedTokens: CuratedToken[] = [
  { symbol: "PUMP", name: "Pump.fun", sector: "DeFi", mintCandidates: ["pumpCmXqMfrsAkQ5r49WcJnRayYRqmXz6ae8H7H9Dfn"] },
  { symbol: "JUP", name: "Jupiter", sector: "DeFi", mintCandidates: ["JUPyiwrYJFskUPiHa7hkeR8VUtAeFoSYbKedZNsDvCN"] },
  { symbol: "RAY", name: "Raydium", sector: "DeFi", mintCandidates: ["4k3Dyjzvzp8eMZWUXbBCjEvwSkkk59S5iCNLY3QrkX6R"] },
  { symbol: "PYTH", name: "Pyth Network", sector: "DeFi", mintCandidates: ["HZ1JovNiVvGrGNiiYvEozEVgZ58xaU3RKwX8eACQBCt3"] },
  { symbol: "JTO", name: "Jito", sector: "DeFi", mintCandidates: ["jtojtomepa8beP8AuQc6eXt5FriJwfFMwQx2v2f9mCL"] },
  { symbol: "KMNO", name: "Kamino", sector: "DeFi", mintCandidates: ["KMNo3nJsBXfcpJTVhZcXLW7RmTwTt4GVFE7suUBo9sS"] },
  { symbol: "ORCA", name: "Orca", sector: "DeFi", mintCandidates: ["orcaEKTdK7LKz57vaAYr9QeNsVEPfiu6QeMU1kektZE"] },
  { symbol: "JLP", name: "Jupiter Perps LP", sector: "DeFi", mintCandidates: ["27G8MtK7VtTcCHkpASjSDdkWWYfoqT6ggEuKidVJidD4"] },
  { symbol: "W", name: "Wormhole", sector: "DeFi", mintCandidates: ["85VBFQZC9TZkfaptBWjvUw7YbZjy52A6mjtPGjstQAmQ"] },
  { symbol: "PENGU", name: "Pudgy Penguins", sector: "Meme", mintCandidates: ["2zMMhcVQEXDtdE6vsFS7S7D5oUodfJHE8vd1gnBouauv"] },
  { symbol: "BONK", name: "Bonk", sector: "Meme", mintCandidates: ["DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263"] },
  { symbol: "WIF", name: "dogwifhat", sector: "Meme", mintCandidates: ["EKpQGSJtjMFqKZ9KQanSqYXRcF8fBopzLHYxdM65zcjm"] },
  { symbol: "FARTCOIN", name: "Fartcoin", sector: "Meme", mintCandidates: ["9BB6NFEcjBCtnNLFko2FqVQBq8HHM13kCyYcdQbgpump"] },
  { symbol: "BAN", name: "Comedian", sector: "Meme", mintCandidates: ["9PR7nCP9DpcUotnDPVLUBUZKu5WAYkwrCUx9wDnSpump"] },
  { symbol: "BOME", name: "BOOK OF MEME", sector: "Meme", mintCandidates: ["ukHH6c7mMyiWCf1b9pnWe25TSpkDDt3H5pQZgZ74J82"] },
  { symbol: "MOODENG", name: "Moo Deng", sector: "Meme", mintCandidates: ["ED5nyyWEzpPPiWimP8vYm7sD7TD3LAt3Q3gRTWHzPJBY"] },
  { symbol: "POPCAT", name: "Popcat", sector: "Meme", mintCandidates: ["7GCihgDB8fe6KNjn2MYtkzZcRjQy3t9GHdC8uHYmW2hr"] },
  { symbol: "PNUT", name: "Peanut the Squirrel", sector: "Meme", mintCandidates: ["2qEHjDLDLbuBgRYvsxhc5D6uDWAivNFZGan56P1tpump"] },
  { symbol: "MEW", name: "cat in a dogs world", sector: "Meme", mintCandidates: ["MEW1gQWJ3nEXg2qgERiKu7FAFj79PHvQVREQUzScPP5"] },
  { symbol: "TROLL", name: "TROLL", sector: "Meme", mintCandidates: ["5UUH9RTDiSpq6HKS6bp4NdU9PNJpXRXuiw6ShBTBhgH2", "M3NC8TeMfosXhHLZC26BP8Et2h6ozcCXYF18nx4pump"] },
  { symbol: "AI16Z", name: "ai16z", sector: "AI", mintCandidates: ["HeLp6NuQkmYB4pYWo2zYs22mESHXPQYzXbB8n4V98jwC"] },
  { symbol: "PIPPIN", name: "pippin", sector: "AI", mintCandidates: ["Dfh5DzRgSvvCFDoYc2ciTkMrbDfRKybA4SoFbPmApump"] },
];

export interface SeismographDataset extends ContagionAnalysis {
  source: "live" | "demo";
  refreshedAt: string;
  sourceMessage: string;
  windowStart: number;
  windowEnd: number;
  solPool: { address: string; liquidityUsd: number };
  excludedTokens: string[];
}

export interface SeismographResponse extends SeismographDataset {
  selectedShock: ReturnType<typeof getShockWaveAt>;
  stale: boolean;
}

interface CachedDataset {
  expiresAt: number;
  dataset: SeismographDataset;
  stale?: boolean;
}

export const STALE_RETRY_MS = 2 * 60 * 1000;
let memoryCache: CachedDataset | null = null;
let lastGood: SeismographDataset | null = null;
let refreshInFlight: Promise<SeismographDataset> | null = null;

function isPool(pool: OnchainPool | undefined): pool is OnchainPool {
  return Boolean(pool?.attributes?.address);
}

function liquidity(pool: OnchainPool): number {
  return Number(pool.attributes.reserve_in_usd ?? 0);
}

function deepestPool(pools: OnchainPool[], minimumLiquidity = MIN_POOL_LIQUIDITY_USD): OnchainPool | null {
  return pools.filter(isPool)
    .filter((pool) => Number.isFinite(liquidity(pool)) && liquidity(pool) > minimumLiquidity)
    .sort((a, b) => liquidity(b) - liquidity(a))[0] ?? null;
}

function isSolUsdcPool(pool: OnchainPool): boolean {
  const tokenIds = [
    pool.relationships?.base_token?.data?.id,
    pool.relationships?.quote_token?.data?.id,
  ];
  return tokenIds.includes(`solana_${SOL_MINT}`) && tokenIds.includes(`solana_${USDC_MINT}`);
}

async function mapWithConcurrency<T, R>(
  input: T[],
  concurrency: number,
  worker: (item: T) => Promise<R>,
): Promise<R[]> {
  const results = new Array<R>(input.length);
  let nextIndex = 0;
  await Promise.all(Array.from({ length: Math.min(concurrency, input.length) }, async () => {
    while (true) {
      const index = nextIndex++;
      if (index >= input.length) return;
      results[index] = await worker(input[index]);
    }
  }));
  return results;
}

function rethrowIfAborted(signal: AbortSignal, error: unknown): void {
  if (signal.aborted) throw signal.reason ?? error;
}

async function fetchLiveDataset(signal: AbortSignal): Promise<SeismographDataset> {
  const solPools = await getSolanaTokenPools(SOL_MINT, signal);
  const solPool = deepestPool(solPools.filter(isSolUsdcPool));
  if (!solPool) throw new Error("No SOL/USDC pool above the $20,000 liquidity threshold");

  const resolvedPools = await mapWithConcurrency(curatedTokens, getCoinGeckoConcurrency(), async (token) => {
    const candidates = await mapWithConcurrency(token.mintCandidates, getCoinGeckoConcurrency(), async (mint) => {
      try {
        return { mint, pool: deepestPool(await getSolanaTokenPools(mint, signal)) };
      } catch (error) {
        rethrowIfAborted(signal, error);
        console.warn(`Skipping unavailable CoinGecko pool for ${token.symbol}:`, error instanceof Error ? error.message : "unknown error");
        return { mint, pool: null };
      }
    });
    const best = candidates
      .filter((candidate): candidate is { mint: string; pool: OnchainPool } => candidate.pool !== null)
      .sort((a, b) => liquidity(b.pool) - liquidity(a.pool))[0];
    return best ? { token, ...best } : null;
  });

  const selected = resolvedPools.filter((entry): entry is NonNullable<typeof entry> => entry !== null);
  const downloaded = await mapWithConcurrency(selected, getCoinGeckoConcurrency(), async ({ token, mint, pool }) => {
    try {
      const candles = await getHourlyPoolCloses(pool.attributes.address, mint, signal);
      if (candles.length < 3) return null;
      return {
        token: {
          symbol: token.symbol,
          name: token.name,
          sector: token.sector,
          mint,
          poolAddress: pool.attributes.address,
          liquidityUsd: liquidity(pool),
        },
        candles,
      };
    } catch (error) {
      rethrowIfAborted(signal, error);
      console.warn(`Skipping unavailable CoinGecko history for ${token.symbol}:`, error instanceof Error ? error.message : "unknown error");
      return null;
    }
  });
  const assets = downloaded.filter((entry): entry is NonNullable<typeof entry> => entry !== null);
  if (assets.length < 5) throw new Error(`Only ${assets.length} curated assets have usable OHLCV history`);

  const solCandles = await getHourlyPoolCloses(solPool.attributes.address, SOL_MINT, signal);
  const analysis = analyzeContagion(solCandles, assets);
  if (analysis.assets.length < 5 || analysis.observations.length < 48) {
    throw new Error("CoinGecko returned insufficient aligned hourly history");
  }
  const timestamps = analysis.observations.map((observation) => observation.timestamp);
  return {
    ...analysis,
    source: "live",
    refreshedAt: new Date().toISOString(),
    sourceMessage: "Live hourly closes from CoinGecko Onchain",
    windowStart: Math.min(...timestamps),
    windowEnd: Math.max(...timestamps),
    solPool: { address: solPool.attributes.address, liquidityUsd: liquidity(solPool) },
    excludedTokens: curatedTokens
      .filter((token) => !analysis.assets.some((asset) => asset.symbol === token.symbol))
      .map((token) => token.symbol),
  };
}

function deterministicNoise(seed: number): number {
  const value = Math.sin(seed * 127.1 + 311.7) * 43_758.5453;
  return (value - Math.floor(value)) * 2 - 1;
}

function createDemoDataset(): SeismographDataset {
  const end = Math.floor(Date.now() / HOUR_MS) * HOUR_MS;
  const start = end - 335 * HOUR_MS;
  const solCandles: PriceCandle[] = [{ timestamp: start, close: 150 }];
  for (let index = 1; index < 336; index += 1) {
    const shock = index === 192 ? -0.085 : index === 193 ? -0.012 : 0;
    const change = Math.sin(index * 0.41) * 0.006 + deterministicNoise(index) * 0.008 + shock;
    solCandles.push({ timestamp: start + index * HOUR_MS, close: solCandles[index - 1].close * Math.exp(change) });
  }
  const tokenCandles = curatedTokens.map((token, tokenIndex) => {
    const beta = 0.55 + (tokenIndex % 8) * 0.2;
    const candles: PriceCandle[] = [{ timestamp: start, close: 1 + tokenIndex }];
    for (let index = 1; index < 336; index += 1) {
      const solReturn = Math.log(solCandles[index].close / solCandles[index - 1].close);
      const sectorWave = Math.sin(index * 0.14 + Math.floor(tokenIndex / 3)) * 0.008;
      const independent = deterministicNoise(index * 31 + tokenIndex) * 0.012;
      const delayedShock = index === 193 && tokenIndex % 3 === 0 ? -0.04 : 0;
      const change = beta * solReturn + sectorWave + independent + delayedShock;
      candles.push({ timestamp: start + index * HOUR_MS, close: candles[index - 1].close * Math.exp(change) });
    }
    return { token, candles };
  });
  const analysis = analyzeContagion(solCandles, tokenCandles);
  const timestamps = analysis.observations.map((observation) => observation.timestamp);
  return {
    ...analysis,
    source: "demo",
    refreshedAt: new Date().toISOString(),
    sourceMessage: "Deterministic demonstration snapshot; not live market data",
    windowStart: Math.min(...timestamps),
    windowEnd: Math.max(...timestamps),
    solPool: { address: "DEMO-SOL-USDC", liquidityUsd: 0 },
    excludedTokens: [],
  };
}

async function readDiskCache(): Promise<CachedDataset | null> {
  const cached = await readServerCache<CachedDataset>("seismograph.json");
  return cached?.dataset?.source === "live" && Number.isFinite(cached.expiresAt) ? cached : null;
}

async function writeDiskCache(dataset: SeismographDataset): Promise<void> {
  await writeServerCache("seismograph.json", { expiresAt: Date.now() + CACHE_TTL_MS, dataset });
}

async function refreshDataset(): Promise<SeismographDataset> {
  const signal = AbortSignal.timeout(28_000);
  try {
    const dataset = await fetchLiveDataset(signal);
    const cached = { expiresAt: Date.now() + CACHE_TTL_MS, dataset };
    memoryCache = cached;
    lastGood = dataset;
    try {
      await writeDiskCache(dataset);
    } catch (error) {
      console.error("Unable to persist Aftershock disk cache:", error instanceof Error ? error.message : "unknown error");
    }
    return dataset;
  } catch (error) {
    console.error("CoinGecko live refresh failed:", error instanceof Error ? error.message : "unknown error");
    if (lastGood) {
      memoryCache = { expiresAt: Date.now() + STALE_RETRY_MS, dataset: lastGood, stale: true };
      return lastGood;
    }
    const dataset = createDemoDataset();
    memoryCache = { expiresAt: Date.now() + STALE_RETRY_MS, dataset };
    return dataset;
  }
}

function startRefresh(): Promise<SeismographDataset> {
  refreshInFlight ??= refreshDataset().finally(() => { refreshInFlight = null; });
  return refreshInFlight;
}

function scheduleRefresh(scheduleAfter?: (task: () => Promise<unknown>) => void): void {
  const task = () => startRefresh();
  if (scheduleAfter) scheduleAfter(task);
  else void task();
}

function response(dataset: SeismographDataset, timestamp: number | undefined, stale: boolean): SeismographResponse {
  const selectedTimestamp = timestamp ?? dataset.shocks[0]?.timestamp ?? dataset.windowEnd;
  return { ...dataset, selectedShock: getShockWaveAt(dataset, selectedTimestamp), stale };
}

export async function getSeismographDataset(
  selectedTimestamp?: number,
  scheduleAfter?: (task: () => Promise<unknown>) => void,
): Promise<SeismographResponse> {
  if (!memoryCache) {
    const diskCache = await readDiskCache();
    if (diskCache) {
      memoryCache = diskCache;
      lastGood = diskCache.dataset;
    }
  }
  const now = Date.now();
  if (memoryCache && memoryCache.expiresAt > now) {
    if (memoryCache.stale) {
      scheduleRefresh(scheduleAfter);
      return response(memoryCache.dataset, selectedTimestamp, true);
    }
    return response(memoryCache.dataset, selectedTimestamp, false);
  }
  if (memoryCache?.dataset.source === "live") lastGood = memoryCache.dataset;
  if (lastGood) {
    scheduleRefresh(scheduleAfter);
    return response(lastGood, selectedTimestamp, true);
  }
  const dataset = await startRefresh();
  return response(dataset, selectedTimestamp, Boolean(memoryCache?.stale));
}
