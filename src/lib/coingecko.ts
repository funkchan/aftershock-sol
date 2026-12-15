import "server-only";
import type { PriceCandle } from "@/lib/contagion";
import { readServerCache, writeServerCache } from "@/lib/server-cache";

export interface OnchainPool {
  id: string;
  type: "pool";
  attributes: {
    address: string;
    name: string;
    reserve_in_usd: string | null;
    [key: string]: unknown;
  };
  relationships?: {
    base_token?: { data?: { id?: string } };
    quote_token?: { data?: { id?: string } };
  };
}

interface OnchainResponse<T> {
  data: T;
}

interface OhlcvResponse {
  data?: {
    attributes?: {
      ohlcv_list?: [number, number, number, number, number, number][];
    };
  };
}

export class CoinGeckoApiError extends Error {
  constructor(readonly status: number, endpoint: string) {
    super(`CoinGecko Onchain request failed (${status}) for ${endpoint}`);
    this.name = "CoinGeckoApiError";
  }
}

const POOL_CACHE_TTL_MS = 24 * 60 * 60 * 1000;
const MAX_429_RETRIES = 3;
let requestCount = 0;
const requestQueue: Array<() => void> = [];
type PoolCacheEntry = { expiresAt: number; pools: OnchainPool[] };
type PoolCacheFile = Record<string, PoolCacheEntry>;
const poolCache = new Map<string, PoolCacheEntry>();
const poolRequests = new Map<string, Promise<OnchainPool[]>>();
let poolCacheLoaded: Promise<void> | null = null;
let poolCacheWrite: Promise<void> = Promise.resolve();

type ApiTier = "demo" | "pro";
let workingTier: { key: string; configured: ApiTier; tier: ApiTier } | null = null;

function configuredPlan(): ApiTier {
  return process.env.COINGECKO_PLAN?.trim().toLowerCase() === "pro" ? "pro" : "demo";
}

function plan(): ApiTier {
  const key = process.env.COINGECKO_API_KEY?.trim();
  const configured = configuredPlan();
  return workingTier && workingTier.key === key && workingTier.configured === configured ? workingTier.tier : configured;
}

function endpoint(tier: ApiTier) {
  return tier === "pro"
    ? { base: "https://pro-api.coingecko.com/api/v3", header: "x-cg-pro-api-key" }
    : { base: "https://api.coingecko.com/api/v3", header: "x-cg-demo-api-key" };
}

async function isPlanMismatch(response: Response): Promise<boolean> {
  if (response.status === 401) return true;
  if (response.status !== 400) return false;
  try {
    const body: unknown = await response.json();
    if (typeof body !== "object" || body === null) return false;
    if ("error_code" in body && body.error_code === 10010) return true;
    if (!("status" in body)) return false;
    const status: unknown = body.status;
    return typeof status === "object" && status !== null && "error_code" in status && status.error_code === 10010;
  } catch (error) {
    if (error instanceof SyntaxError) return false;
    throw error;
  }
}

export function getCoinGeckoConcurrency(): number {
  return plan() === "demo" ? 2 : 5;
}

async function acquireRequestSlot(signal?: AbortSignal): Promise<() => void> {
  const maximum = getCoinGeckoConcurrency();
  if (signal?.aborted) throw signal.reason;
  if (requestCount >= maximum) {
    await new Promise<void>((resolve, reject) => {
      const wake = () => {
        signal?.removeEventListener("abort", abort);
        resolve();
      };
      const abort = () => {
        const index = requestQueue.indexOf(wake);
        if (index >= 0) requestQueue.splice(index, 1);
        reject(signal?.reason);
      };
      requestQueue.push(wake);
      signal?.addEventListener("abort", abort, { once: true });
      if (signal?.aborted) abort();
    });
  }
  if (signal?.aborted) throw signal.reason;
  requestCount += 1;
  return () => {
    requestCount -= 1;
    requestQueue.shift()?.();
  };
}

export function isCoinGeckoConfigured(): boolean {
  return Boolean(process.env.COINGECKO_API_KEY?.trim());
}

async function request<T>(path: string, params = new URLSearchParams(), signal?: AbortSignal): Promise<T> {
  const key = process.env.COINGECKO_API_KEY?.trim();
  if (!key) throw new Error("COINGECKO_API_KEY is not configured");

  const configured = configuredPlan();
  let tier = plan();
  let triedAlternate = false;
  for (let attempt = 0; attempt <= MAX_429_RETRIES; attempt += 1) {
    const host = endpoint(tier);
    const release = await acquireRequestSlot(signal);
    let response: Response;
    try {
      response = await fetch(`${host.base}${path}?${params.toString()}`, {
        headers: { [host.header]: key, accept: "application/json" },
        cache: "no-store",
        signal: signal ? AbortSignal.any([signal, AbortSignal.timeout(15_000)]) : AbortSignal.timeout(15_000),
      });
    } finally {
      release();
    }
    if (response.ok) {
      workingTier = { key, configured, tier };
      return response.json() as Promise<T>;
    }
    if (!triedAlternate && await isPlanMismatch(response)) {
      triedAlternate = true;
      tier = tier === "demo" ? "pro" : "demo";
      attempt -= 1;
      continue;
    }
    if (response.status !== 429 || attempt === MAX_429_RETRIES) {
      throw new CoinGeckoApiError(response.status, path);
    }
    const retryAfter = response.headers.get("retry-after");
    const retryAt = retryAfter && Number.isFinite(Number(retryAfter))
      ? Number(retryAfter) * 1000
      : retryAfter && Number.isFinite(Date.parse(retryAfter))
        ? Math.max(0, Date.parse(retryAfter) - Date.now())
        : 500 * 2 ** attempt;
    if (signal && retryAt >= 27_000) throw new CoinGeckoApiError(429, path);
    await new Promise<void>((resolve, reject) => {
      if (signal?.aborted) {
        reject(signal.reason);
        return;
      }
      const timer = setTimeout(() => {
        signal?.removeEventListener("abort", abort);
        resolve();
      }, Math.min(Math.max(0, retryAt), 2_147_483_647));
      const abort = () => {
        clearTimeout(timer);
        reject(signal?.reason);
      };
      signal?.addEventListener("abort", abort, { once: true });
    });
  }
  throw new CoinGeckoApiError(429, path);
}

async function loadPoolCache(): Promise<void> {
  poolCacheLoaded ??= (async () => {
    const cached = await readServerCache<PoolCacheFile>("token-pools.json");
    if (!cached) return;
    for (const [mint, entry] of Object.entries(cached)) {
      if (entry && Number.isFinite(entry.expiresAt) && entry.expiresAt > Date.now() && Array.isArray(entry.pools)) {
        poolCache.set(mint, entry);
      }
    }
  })();
  await poolCacheLoaded;
}

async function persistPoolCache(): Promise<void> {
  const file: PoolCacheFile = Object.fromEntries(poolCache);
  poolCacheWrite = poolCacheWrite.catch(() => undefined).then(() => writeServerCache("token-pools.json", file));
  try {
    await poolCacheWrite;
  } catch (error) {
    console.warn("Unable to persist CoinGecko mint-to-pool cache:", error instanceof Error ? error.message : "unknown error");
  }
}

export async function getSolanaTokenPools(mint: string, signal?: AbortSignal): Promise<OnchainPool[]> {
  await loadPoolCache();
  const cached = poolCache.get(mint);
  if (cached && cached.expiresAt > Date.now()) return cached.pools;
  const pending = poolRequests.get(mint);
  if (pending) return pending;
  const lookup = (async () => {
    const params = new URLSearchParams({
      include: "base_token,quote_token",
      page: "1",
    });
    const response = await request<OnchainResponse<OnchainPool[]>>(
      `/onchain/networks/solana/tokens/${encodeURIComponent(mint)}/pools`,
      params,
      signal,
    );
    poolCache.set(mint, { expiresAt: Date.now() + POOL_CACHE_TTL_MS, pools: response.data });
    await persistPoolCache();
    return response.data;
  })();
  poolRequests.set(mint, lookup);
  try {
    return await lookup;
  } finally {
    poolRequests.delete(mint);
  }
}

export async function getHourlyPoolCloses(poolAddress: string, tokenMint: string, signal?: AbortSignal): Promise<PriceCandle[]> {
  const params = new URLSearchParams({
    aggregate: "1",
    limit: "336",
    currency: "usd",
    token: tokenMint,
    include_empty_intervals: "true",
  });
  const response = await request<OhlcvResponse>(
    `/onchain/networks/solana/pools/${encodeURIComponent(poolAddress)}/ohlcv/hour`,
    params,
    signal,
  );
  const currentHour = Math.floor(Date.now() / 3_600_000) * 3_600_000;
  return (response.data?.attributes?.ohlcv_list ?? [])
    .map(([timestamp, , , , close]) => ({ timestamp: timestamp * 1000, close }))
    .filter((candle) => Number.isFinite(candle.timestamp) && candle.timestamp < currentHour && Number.isFinite(candle.close) && candle.close > 0)
    .sort((a, b) => a.timestamp - b.timestamp);
}
