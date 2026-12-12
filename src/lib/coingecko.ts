import "server-only";
import type { PriceCandle } from "@/lib/contagion";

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

const hosts = [
  { base: "https://pro-api.coingecko.com/api/v3", header: "x-cg-pro-api-key" },
  { base: "https://api.coingecko.com/api/v3", header: "x-cg-demo-api-key" },
] as const;

export function isCoinGeckoConfigured(): boolean {
  return Boolean(process.env.COINGECKO_API_KEY?.trim());
}

async function request<T>(path: string, params = new URLSearchParams()): Promise<T> {
  const key = process.env.COINGECKO_API_KEY?.trim();
  if (!key) throw new Error("COINGECKO_API_KEY is not configured");

  let lastStatus: number | undefined;
  for (const [index, host] of hosts.entries()) {
    let response: Response;
    try {
      response = await fetch(`${host.base}${path}?${params.toString()}`, {
        headers: { [host.header]: key, accept: "application/json" },
        cache: "no-store",
        signal: AbortSignal.timeout(20_000),
      });
    } catch (error) {
      if (index === 0) continue;
      throw error;
    }
    if (response.ok) return response.json() as Promise<T>;
    lastStatus = response.status;
    if (![401, 403, 429, 500, 502, 503, 504].includes(response.status)) {
      throw new CoinGeckoApiError(response.status, path);
    }
  }
  throw new CoinGeckoApiError(lastStatus ?? 0, path);
}

export async function getSolanaTokenPools(mint: string): Promise<OnchainPool[]> {
  const params = new URLSearchParams({
    include: "base_token,quote_token",
    page: "1",
  });
  const response = await request<OnchainResponse<OnchainPool[]>>(
    `/onchain/networks/solana/tokens/${encodeURIComponent(mint)}/pools`,
    params,
  );
  return response.data;
}

export async function getHourlyPoolCloses(poolAddress: string, tokenMint: string): Promise<PriceCandle[]> {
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
  );
  return (response.data?.attributes?.ohlcv_list ?? [])
    .map(([timestamp, , , , close]) => ({ timestamp: timestamp * 1000, close }))
    .filter((candle) => Number.isFinite(candle.timestamp) && Number.isFinite(candle.close) && candle.close > 0)
    .sort((a, b) => a.timestamp - b.timestamp);
}
