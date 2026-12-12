import type { ReturnObservation, ShockWave } from "./contagion";

export interface Magnitude {
  value: number;
  severity: number;
  primaryCount: number;
  primaryTotal: number;
  delayedCount: number;
  delayedTotal: number;
}

/**
 * An illustrative index, not an earthquake magnitude. Breadth denominators
 * include only tokens observed in the corresponding hour.
 */
export function shockMagnitude(shock: ShockWave, observations: ReturnObservation[]): Magnitude | null {
  const primary = observations.find((item) => item.timestamp === shock.timestamp);
  const delayed = observations.find((item) => item.timestamp === shock.timestamp + 3_600_000);
  if (!primary || !delayed) return null;
  const primaryValues = Object.values(primary.residual);
  const delayedValues = Object.values(delayed.residual);
  if (!primaryValues.length || !delayedValues.length) return null;
  const primaryCount = primaryValues.filter((value) => value < -0.02).length;
  const delayedCount = delayedValues.filter((value) => value < -0.02).length;
  const severity = Math.min(1, Math.max(0, -primary.sol) / 0.1);
  return {
    value: 1 + 8 * (0.4 * severity + 0.35 * primaryCount / primaryValues.length + 0.25 * delayedCount / delayedValues.length),
    severity,
    primaryCount,
    primaryTotal: primaryValues.length,
    delayedCount,
    delayedTotal: delayedValues.length,
  };
}
