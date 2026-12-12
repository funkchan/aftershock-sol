import assert from "node:assert/strict";
import test from "node:test";
import {
  analyzeContagion,
  fitOlsBeta,
  pearsonCorrelation,
  solAdjustedResidual,
  type PriceCandle,
} from "@/lib/contagion";
import { magnitudeTier, shockMagnitude } from "@/lib/observatory";

const hour = 3_600_000;

function candlesFromReturns(returns: number[], start: number): PriceCandle[] {
  const candles = [{ timestamp: start, close: 100 }];
  for (const [index, value] of returns.entries()) {
    candles.push({
      timestamp: start + (index + 1) * hour,
      close: candles[index].close * Math.exp(value),
    });
  }
  return candles;
}

test("OLS beta and R-squared use aligned hourly returns", () => {
  const sol = Array.from({ length: 48 }, (_, index) => Math.sin(index * 0.7) * 0.08);
  const asset = sol.map((value) => 1.75 * value);
  const fit = fitOlsBeta(asset, sol);

  assert.ok(Math.abs(fit.beta - 1.75) < 1e-12);
  assert.ok(Math.abs(fit.rSquared - 1) < 1e-12);
  assert.throws(() => fitOlsBeta(sol.slice(0, 47), sol.slice(0, 47)), /48 aligned hourly returns/);
});

test("SOL-adjusted residual subtracts the fitted SOL move", () => {
  assert.ok(Math.abs(solAdjustedResidual(-0.06, -0.02, 2) + 0.02) < 1e-12);
});

test("Pearson correlation handles positive, negative, and constant series", () => {
  const first = Array.from({ length: 10 }, (_, index) => index);
  assert.equal(pearsonCorrelation(first, first.map((value) => value * 2)), 1);
  assert.equal(pearsonCorrelation(first, first.map((value) => -value)), -1);
  assert.equal(pearsonCorrelation(first, first.map(() => 1)), null);
  assert.equal(pearsonCorrelation(first.slice(0, 9), first.slice(0, 9)), null);
});

test("OLS excludes tokens below 48 aligned hourly returns", () => {
  const start = Date.UTC(2026, 0, 1);
  const returns = Array.from({ length: 48 }, (_, index) => Math.sin(index * 0.7) * 0.01);
  const sol = candlesFromReturns(returns, start);
  const short = candlesFromReturns(returns.slice(0, 47), start);
  const complete = candlesFromReturns(returns, start);
  assert.equal(analyzeContagion(sol, [
    { token: { symbol: "SHORT", name: "Short", sector: "AI" }, candles: short },
    { token: { symbol: "READY", name: "Ready", sector: "AI" }, candles: complete },
  ]).assets.map((asset) => asset.symbol).join(","), "READY");
});

test("shock detector compares first-hour residual damage with the following hour", () => {
  const start = Date.UTC(2026, 0, 1);
  const solReturns = Array.from({ length: 64 }, (_, index) => Math.sin(index * 0.7) * 0.004);
  solReturns[32] = -0.08;
  solReturns[33] = 0.03;

  const tokenReturns = solReturns.map((value, index) => value * 0.9 + Math.cos(index * 0.9) * 0.002);
  tokenReturns[32] -= 0.05;
  tokenReturns[33] -= 0.04;
  const analysis = analyzeContagion(candlesFromReturns(solReturns, start), [{
    token: { symbol: "TEST", name: "Test token", sector: "DeFi" },
    candles: candlesFromReturns(tokenReturns, start),
  }]);

  const timestamp = start + 33 * hour;
  const shock = analysis.shocks.find((item) => item.timestamp === timestamp);
  assert.ok(shock);
  assert.ok(shock.firstBlast.some((asset) => asset.worseThanBeta));
  assert.equal(shock.aftershockWave.timestamp, timestamp + hour);
  assert.ok(shock.aftershockWave.solMove !== null && shock.aftershockWave.solMove > 0);
  assert.ok(shock.aftershockWave.assets.some((asset) => asset.symbol === "TEST"));
  const magnitude = shockMagnitude(shock, analysis.observations);
  assert.ok(magnitude);
  assert.equal(magnitude.primaryCount, 1);
  assert.equal(magnitude.delayedCount, 1);
  assert.ok(Math.abs(magnitude.value - (1 + 8 * (0.4 * 0.8 + 0.35 + 0.25))) < 1e-10);
  assert.equal(shockMagnitude(shock, analysis.observations.filter((item) => item.timestamp !== timestamp + hour)), null);
});

test("magnitude uses each hour's observed breadth and caps SOL severity", () => {
  const start = Date.UTC(2026, 0, 1);
  const sol = Array.from({ length: 52 }, (_, index) => index === 1 ? -0.2 : Math.sin(index * 0.7) * 0.02);
  const analysis = analyzeContagion(candlesFromReturns(sol, start), [
    { token: { symbol: "A", name: "A", sector: "AI" }, candles: candlesFromReturns(sol.map((value, index) => index === 1 ? -0.3 : value * 0.9), start) },
    { token: { symbol: "B", name: "B", sector: "Meme" }, candles: candlesFromReturns(sol.map((value, index) => index === 1 ? -0.1 : value * 1.1 + Math.cos(index) * 0.001), start) },
  ]);
  const shock = analysis.shocks.find((item) => item.timestamp === start + 2 * hour);
  assert.ok(shock);
  const observations = analysis.observations.map((item) => item.timestamp === start + 3 * hour
    ? { ...item, residual: { A: -0.03 } }
    : item.timestamp === start + 2 * hour ? { ...item, residual: { A: -0.03, B: -0.02 } } : item);
  const magnitude = shockMagnitude(shock, observations);
  assert.ok(magnitude);
  assert.equal(magnitude.severity, 1);
  assert.equal(magnitude.primaryCount, 1);
  assert.equal(magnitude.delayedTotal, 1);
  assert.equal(magnitude.value, 1 + 8 * (0.4 + 0.35 / 2 + 0.25));
});

test("magnitude tiers follow the displayed one-decimal score", () => {
  assert.equal(magnitudeTier(null), null);
  assert.equal(magnitudeTier(2.94), "MINOR");
  assert.equal(magnitudeTier(2.96), "MODERATE");
  assert.equal(magnitudeTier(5), "STRONG");
  assert.equal(magnitudeTier(7), "SEVERE");
});
