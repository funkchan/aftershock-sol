export interface PriceCandle {
  timestamp: number;
  close: number;
}

export interface TokenDefinition {
  symbol: string;
  name: string;
  sector: "DeFi" | "Meme" | "AI";
  mint?: string;
  poolAddress?: string;
  liquidityUsd?: number;
}

export interface ReturnObservation {
  timestamp: number;
  sol: number;
  raw: Record<string, number>;
  residual: Record<string, number>;
  breadth: number;
}

export interface AssetRegression extends TokenDefinition {
  beta: number;
  rSquared: number;
  observationCount: number;
}

export interface CorrelationMatrix {
  symbols: string[];
  values: (number | null)[][];
  topPairs: { first: string; second: string; correlation: number }[];
  isolated: { symbol: string; meanAbsoluteCorrelation: number }[];
}

export interface CorrelationAnalysis {
  allHours: CorrelationMatrix;
  drawdownHours: CorrelationMatrix;
}

export interface ShockAssetMove extends TokenDefinition {
  rawReturn: number;
  adjustedReturn: number;
  worseThanBeta: boolean;
}

export interface ShockWave {
  timestamp: number;
  solMove: number;
  residualBreadth: number;
  score: number;
  firstBlast: ShockAssetMove[];
  aftershockWave: {
    timestamp: number;
    solMove: number | null;
    assets: ShockAssetMove[];
  };
}

export interface ContagionAnalysis {
  observations: ReturnObservation[];
  assets: AssetRegression[];
  rawCorrelations: CorrelationAnalysis;
  residualCorrelations: CorrelationAnalysis;
  shocks: ShockWave[];
}

export const MIN_REGRESSION_HOURS = 48;
export const MIN_CORRELATION_HOURS = 10;

export function pearsonCorrelation(first: number[], second: number[]): number | null {
  if (first.length !== second.length || first.length < MIN_CORRELATION_HOURS) return null;
  const firstMean = first.reduce((sum, value) => sum + value, 0) / first.length;
  const secondMean = second.reduce((sum, value) => sum + value, 0) / second.length;
  let covariance = 0;
  let firstVariance = 0;
  let secondVariance = 0;
  for (let index = 0; index < first.length; index += 1) {
    const firstDelta = first[index] - firstMean;
    const secondDelta = second[index] - secondMean;
    covariance += firstDelta * secondDelta;
    firstVariance += firstDelta ** 2;
    secondVariance += secondDelta ** 2;
  }
  const denominator = Math.sqrt(firstVariance * secondVariance);
  return denominator === 0 ? null : covariance / denominator;
}

export function fitOlsBeta(assetReturns: number[], solReturns: number[]): { beta: number; rSquared: number } {
  if (assetReturns.length !== solReturns.length || assetReturns.length < MIN_REGRESSION_HOURS) {
    throw new Error(`OLS requires at least ${MIN_REGRESSION_HOURS} aligned hourly returns`);
  }
  const solMean = solReturns.reduce((sum, value) => sum + value, 0) / solReturns.length;
  const assetMean = assetReturns.reduce((sum, value) => sum + value, 0) / assetReturns.length;
  let covariance = 0;
  let solVariance = 0;
  let assetVariance = 0;
  for (let index = 0; index < solReturns.length; index += 1) {
    const solDelta = solReturns[index] - solMean;
    const assetDelta = assetReturns[index] - assetMean;
    covariance += solDelta * assetDelta;
    solVariance += solDelta ** 2;
    assetVariance += assetDelta ** 2;
  }
  const beta = solVariance === 0 ? 0 : covariance / solVariance;
  const correlation = pearsonCorrelation(assetReturns, solReturns);
  return { beta, rSquared: correlation === null ? 0 : correlation ** 2 };
}

export function solAdjustedResidual(assetReturn: number, solReturn: number, beta: number): number {
  return assetReturn - beta * solReturn;
}

function logReturns(candles: PriceCandle[]): Map<number, number> {
  const closes = new Map<number, number>();
  for (const candle of candles) {
    if (!Number.isFinite(candle.close) || candle.close <= 0) continue;
    closes.set(Math.floor(candle.timestamp / 3_600_000) * 3_600_000, candle.close);
  }
  const timestamps = [...closes.keys()].sort((a, b) => a - b);
  const returns = new Map<number, number>();
  for (let index = 1; index < timestamps.length; index += 1) {
    const previousHour = timestamps[index - 1];
    const hour = timestamps[index];
    if (hour - previousHour !== 3_600_000) continue;
    returns.set(hour, Math.log(closes.get(hour)! / closes.get(previousHour)!));
  }
  return returns;
}

function quantile(values: number[], percentile: number): number {
  const sorted = [...values].sort((a, b) => a - b);
  if (!sorted.length) return 0;
  return sorted[Math.max(0, Math.ceil(percentile * sorted.length) - 1)];
}

function correlationMatrix(series: Map<string, Map<number, number>>, timestamps: number[]): CorrelationMatrix {
  const symbols = [...series.keys()];
  const values = symbols.map((first) => symbols.map((second) => {
    if (first === second) return 1;
    const firstSeries = series.get(first)!;
    const secondSeries = series.get(second)!;
    const shared = timestamps.filter((timestamp) => firstSeries.has(timestamp) && secondSeries.has(timestamp));
    return pearsonCorrelation(shared.map((timestamp) => firstSeries.get(timestamp)!), shared.map((timestamp) => secondSeries.get(timestamp)!));
  }));
  const pairs: CorrelationMatrix["topPairs"] = [];
  for (let first = 0; first < symbols.length; first += 1) {
    for (let second = first + 1; second < symbols.length; second += 1) {
      const correlation = values[first][second];
      if (correlation !== null) pairs.push({ first: symbols[first], second: symbols[second], correlation });
    }
  }
  const isolated = symbols.map((symbol, index) => {
    const correlations = values[index].filter((value): value is number => value !== null && value !== 1);
    return {
      symbol,
      meanAbsoluteCorrelation: correlations.length
        ? correlations.reduce((sum, value) => sum + Math.abs(value), 0) / correlations.length
        : 0,
    };
  }).sort((a, b) => a.meanAbsoluteCorrelation - b.meanAbsoluteCorrelation);
  return {
    symbols,
    values,
    topPairs: pairs.sort((a, b) => Math.abs(b.correlation) - Math.abs(a.correlation)).slice(0, 10),
    isolated,
  };
}

function compareCorrelations(
  assetReturns: Map<string, Map<number, number>>,
  residualReturns: Map<string, Map<number, number>>,
  solReturns: Map<number, number>,
): CorrelationAnalysis {
  const allHours = [...solReturns.keys()].sort((a, b) => a - b);
  const drawdownThreshold = quantile([...solReturns.values()], 0.1);
  const drawdownHours = allHours.filter((timestamp) => solReturns.get(timestamp)! <= drawdownThreshold);
  return {
    allHours: correlationMatrix(assetReturns, allHours),
    drawdownHours: correlationMatrix(assetReturns, drawdownHours),
  };
}

export function analyzeContagion(
  solCandles: PriceCandle[],
  tokenCandles: { token: TokenDefinition; candles: PriceCandle[] }[],
): ContagionAnalysis {
  const solReturns = logReturns(solCandles);
  const rawBySymbol = new Map<string, Map<number, number>>();
  const residualBySymbol = new Map<string, Map<number, number>>();
  const assets: AssetRegression[] = [];

  for (const { token, candles } of tokenCandles) {
    const tokenReturns = logReturns(candles);
    const sharedHours = [...tokenReturns.keys()].filter((hour) => solReturns.has(hour)).sort((a, b) => a - b);
    if (sharedHours.length < MIN_REGRESSION_HOURS) continue;
    const rawValues = sharedHours.map((hour) => tokenReturns.get(hour)!);
    const solValues = sharedHours.map((hour) => solReturns.get(hour)!);
    const regression = fitOlsBeta(rawValues, solValues);
    const rawSeries = new Map(sharedHours.map((hour, index) => [hour, rawValues[index]]));
    const residualSeries = new Map(sharedHours.map((hour, index) => [
      hour,
      solAdjustedResidual(rawValues[index], solValues[index], regression.beta),
    ]));
    rawBySymbol.set(token.symbol, rawSeries);
    residualBySymbol.set(token.symbol, residualSeries);
    assets.push({ ...token, ...regression, observationCount: sharedHours.length });
  }

  const timestamps = [...solReturns.keys()].sort((a, b) => a - b);
  const observations: ReturnObservation[] = timestamps.map((timestamp) => {
    const raw: Record<string, number> = {};
    const residual: Record<string, number> = {};
    for (const token of assets) {
      const rawValue = rawBySymbol.get(token.symbol)?.get(timestamp);
      const residualValue = residualBySymbol.get(token.symbol)?.get(timestamp);
      if (rawValue !== undefined && residualValue !== undefined) {
        raw[token.symbol] = rawValue;
        residual[token.symbol] = residualValue;
      }
    }
    return {
      timestamp,
      sol: solReturns.get(timestamp)!,
      raw,
      residual,
      breadth: Object.values(residual).filter((value) => value < -0.02).length,
    };
  });

  const rawCorrelations = compareCorrelations(rawBySymbol, rawBySymbol, solReturns);
  const residualCorrelations = compareCorrelations(residualBySymbol, residualBySymbol, solReturns);
  const solThreshold = quantile([...solReturns.values()], 0.1);
  const observationByHour = new Map(observations.map((observation) => [observation.timestamp, observation]));
  const candidates = observations.filter((observation) => observation.sol <= solThreshold || observation.breadth > 0);
  const shocks = candidates.map((observation) => {
    const nextHour = observationByHour.get(observation.timestamp + 3_600_000);
    const moves = (hour: ReturnObservation | undefined): ShockAssetMove[] => {
      if (!hour) return [];
      return assets.flatMap((asset) => {
        const rawReturn = hour.raw[asset.symbol];
        const adjustedReturn = hour.residual[asset.symbol];
        if (rawReturn === undefined || adjustedReturn === undefined) return [];
        return [{
          symbol: asset.symbol,
          name: asset.name,
          sector: asset.sector,
          rawReturn,
          adjustedReturn,
          worseThanBeta: adjustedReturn < -0.02,
        }];
      }).sort((a, b) => a.adjustedReturn - b.adjustedReturn);
    };
    return {
      timestamp: observation.timestamp,
      solMove: observation.sol,
      residualBreadth: observation.breadth,
      score: Math.max(0, -observation.sol) + observation.breadth * 0.02,
      firstBlast: moves(observation),
      aftershockWave: {
        timestamp: observation.timestamp + 3_600_000,
        solMove: nextHour?.sol ?? null,
        assets: moves(nextHour).filter((asset) => asset.worseThanBeta),
      },
    };
  }).sort((a, b) => b.score - a.score).slice(0, 32);

  return { observations, assets, rawCorrelations, residualCorrelations, shocks };
}

export function getShockWaveAt(analysis: ContagionAnalysis, timestamp: number): ShockWave | null {
  const hour = Math.floor(timestamp / 3_600_000) * 3_600_000;
  const observation = analysis.observations.find((item) => item.timestamp === hour);
  if (!observation) return null;
  const nextHour = analysis.observations.find((item) => item.timestamp === hour + 3_600_000);
  const moves = (item: ReturnObservation | undefined): ShockAssetMove[] => {
    if (!item) return [];
    return analysis.assets.flatMap((asset) => {
      const rawReturn = item.raw[asset.symbol];
      const adjustedReturn = item.residual[asset.symbol];
      if (rawReturn === undefined || adjustedReturn === undefined) return [];
      return [{
        symbol: asset.symbol,
        name: asset.name,
        sector: asset.sector,
        rawReturn,
        adjustedReturn,
        worseThanBeta: adjustedReturn < -0.02,
      }];
    }).sort((a, b) => a.adjustedReturn - b.adjustedReturn);
  };
  return {
    timestamp: hour,
    solMove: observation.sol,
    residualBreadth: observation.breadth,
    score: Math.max(0, -observation.sol) + observation.breadth * 0.02,
    firstBlast: moves(observation),
    aftershockWave: {
      timestamp: hour + 3_600_000,
      solMove: nextHour?.sol ?? null,
      assets: moves(nextHour).filter((asset) => asset.worseThanBeta),
    },
  };
}
