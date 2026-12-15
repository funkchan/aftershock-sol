import assert from "node:assert/strict";
import test, { type TestContext } from "node:test";
import { CoinGeckoApiError, getCoinGeckoConcurrency, getHourlyPoolCloses } from "@/lib/coingecko";

function setPlan(t: TestContext, key: string, plan: string) {
  const previousKey = process.env.COINGECKO_API_KEY;
  const previousPlan = process.env.COINGECKO_PLAN;
  process.env.COINGECKO_API_KEY = key;
  process.env.COINGECKO_PLAN = plan;
  t.after(() => {
    if (previousKey === undefined) delete process.env.COINGECKO_API_KEY;
    else process.env.COINGECKO_API_KEY = previousKey;
    if (previousPlan === undefined) delete process.env.COINGECKO_PLAN;
    else process.env.COINGECKO_PLAN = previousPlan;
  });
}

test("a Demo plan retries a 10010 mismatch on Pro and remembers the working tier", async (t) => {
  setPlan(t, "test-pro-key", "demo");
  const calls: Array<{ url: string; headers: Headers }> = [];
  t.mock.method(globalThis, "fetch", async (input: Parameters<typeof fetch>[0], init?: Parameters<typeof fetch>[1]) => {
    calls.push({ url: String(input), headers: new Headers(init?.headers) });
    if (calls.length === 1) {
      return Response.json({ timestamp: "2026-12-15T00:00:00Z", error_code: 10010, status: { error_message: "Pro key, use pro-api" } }, { status: 400 });
    }
    return Response.json({ data: { attributes: { ohlcv_list: [] } } });
  });

  await getHourlyPoolCloses("pool", "mint");
  await getHourlyPoolCloses("pool", "mint");

  assert.equal(calls.length, 3);
  assert.match(calls[0].url, /^https:\/\/api\.coingecko\.com\//);
  assert.equal(calls[0].headers.get("x-cg-demo-api-key"), "test-pro-key");
  for (const call of calls.slice(1)) {
    assert.match(call.url, /^https:\/\/pro-api\.coingecko\.com\//);
    assert.equal(call.headers.get("x-cg-pro-api-key"), "test-pro-key");
  }
  assert.equal(getCoinGeckoConcurrency(), 5);
});

test("a nested 10010 mismatch also retries on the other tier", async (t) => {
  setPlan(t, "test-nested-key", "auto");
  const urls: string[] = [];
  t.mock.method(globalThis, "fetch", async (input: Parameters<typeof fetch>[0]) => {
    urls.push(String(input));
    if (urls.length === 1) return Response.json({ status: { error_code: 10010 } }, { status: 400 });
    return Response.json({ data: { attributes: { ohlcv_list: [] } } });
  });

  await getHourlyPoolCloses("pool", "mint");
  assert.equal(urls.length, 2);
  assert.match(urls[0], /^https:\/\/api\.coingecko\.com\//);
  assert.match(urls[1], /^https:\/\/pro-api\.coingecko\.com\//);
});

test("a Pro plan retries a 401 on Demo and honors 429 backoff", async (t) => {
  setPlan(t, "test-demo-key", "pro");
  const urls: string[] = [];
  t.mock.method(globalThis, "fetch", async (input: Parameters<typeof fetch>[0]) => {
    urls.push(String(input));
    if (urls.length === 1) return new Response(null, { status: 401 });
    if (urls.length === 2) return new Response(null, { status: 429, headers: { "retry-after": "0" } });
    return Response.json({ data: { attributes: { ohlcv_list: [] } } });
  });

  await getHourlyPoolCloses("pool", "mint");
  assert.equal(urls.length, 3);
  assert.match(urls[0], /^https:\/\/pro-api\.coingecko\.com\//);
  assert.ok(urls.slice(1).every((url) => url.startsWith("https://api.coingecko.com/")));
  assert.equal(getCoinGeckoConcurrency(), 2);
});

test("unrelated 400 errors do not retry on the other tier", async (t) => {
  setPlan(t, "test-bad-request", "auto");
  const fetchMock = t.mock.method(globalThis, "fetch", async () =>
    Response.json({ status: { error_code: 10000 } }, { status: 400 }));

  await assert.rejects(getHourlyPoolCloses("pool", "mint"), (error: unknown) =>
    error instanceof CoinGeckoApiError && error.status === 400);
  assert.equal(fetchMock.mock.callCount(), 1);
});

test("a failed alternate tier is not remembered or retried again", async (t) => {
  setPlan(t, "test-invalid-key", "demo");
  const fetchMock = t.mock.method(globalThis, "fetch", async () => new Response(null, { status: 401 }));

  await assert.rejects(getHourlyPoolCloses("pool", "mint"), (error: unknown) =>
    error instanceof CoinGeckoApiError && error.status === 401);
  assert.equal(fetchMock.mock.callCount(), 2);
  assert.equal(getCoinGeckoConcurrency(), 2);
});
