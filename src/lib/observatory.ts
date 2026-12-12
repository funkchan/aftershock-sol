import type { ReturnObservation, ShockWave } from "./contagion";

export interface Magnitude {
  value: number;
  severity: number;
  primaryCount: number;
  primaryTotal: number;
  delayedCount: number;
  delayedTotal: number;
}

export const severityRamp = {
  MINOR: "#aebfc2",
  MODERATE: "#e1bd79",
  STRONG: "#f19a6f",
  SEVERE: "#f08078",
} as const;

export function magnitudeTier(value: number | null): keyof typeof severityRamp | null {
  if (value === null) return null;
  const displayed = Math.round(value * 10) / 10;
  return displayed < 3 ? "MINOR" : displayed < 5 ? "MODERATE" : displayed < 7 ? "STRONG" : "SEVERE";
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
