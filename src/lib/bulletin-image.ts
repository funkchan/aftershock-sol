import type { ReturnObservation, ShockWave } from "./contagion";
import { magnitudeTier, severityRamp, shockMagnitude } from "./observatory";

const pct = (value: number | null | undefined) => value == null ? "—" : `${(value * 100).toFixed(2)}%`;

export async function exportBulletinImage(shock: ShockWave, observations: ReturnObservation[], source: string, stale: boolean): Promise<void> {
  const canvas = document.createElement("canvas");
  canvas.width = 1600;
  canvas.height = 900;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Canvas is unavailable in this browser.");
  const magnitude = shockMagnitude(shock, observations);
  const tier = magnitudeTier(magnitude?.value ?? null);
  const color = tier ? severityRamp[tier] : "#b0bfc1";
  const monoFont = getComputedStyle(document.body).getPropertyValue("--font-mono").trim() || "monospace";
  const text = (value: string, x: number, y: number, size: number, fill = "#e8eeee", weight = 400) => {
    ctx.fillStyle = fill;
    ctx.font = `${weight} ${size}px ${monoFont}`;
    ctx.fillText(value, x, y);
  };
  ctx.fillStyle = "#0B0F12";
  ctx.fillRect(0, 0, 1600, 900);
  ctx.strokeStyle = "#455155";
  ctx.strokeRect(36.5, 36.5, 1527, 827);
  text("AFTERSHOCK  /  SOLANA LONG-TAIL OBSERVATORY", 80, 95, 23, "#bdcaca", 600);
  text(source === "demo" ? "DEMO SNAPSHOT / NOT MARKET DATA" : stale ? "STALE LIVE SNAPSHOT / LAST GOOD DATA" : "LIVE COINGECKO SNAPSHOT", 80, 135, 21, "#e1bd79", 600);
  text(`M ${magnitude?.value.toFixed(1) ?? "—"}`, 80, 258, 104, color, 700);
  text(tier ?? "UNAVAILABLE", 82, 300, 24, color, 600);
  text("SOL BETA SHOCK EPICENTER", 720, 190, 22, "#b0bfc1");
  text(`SOL ${pct(shock.solMove)}`, 720, 250, 48, "#f2f5f4", 600);
  text(new Intl.DateTimeFormat("en-US", { dateStyle: "long", timeStyle: "short", timeZone: "UTC" }).format(shock.timestamp) + " UTC", 720, 292, 23);
  ctx.strokeStyle = "#455155";
  ctx.beginPath(); ctx.moveTo(80, 335); ctx.lineTo(1520, 335); ctx.stroke();
  text("FIRST BLAST / T", 80, 385, 22, "#f08078", 600);
  text(magnitude ? `${magnitude.primaryCount} / ${magnitude.primaryTotal} tokens below beta` : "Breadth unavailable", 80, 425, 25);
  text("AFTERSHOCK WAVE / T+1H", 720, 385, 22, "#e1bd79", 600);
  text(magnitude ? `${magnitude.delayedCount} / ${magnitude.delayedTotal} tokens below beta` : "Breadth unavailable", 720, 425, 25);
  text(`SOL ${pct(shock.aftershockWave.solMove)}`, 720, 464, 22, "#c8d2d2");
  text("MOST AFFECTED / T RESIDUAL", 80, 510, 21, "#b0bfc1", 600);
  const affected = shock.firstBlast.filter((asset) => asset.worseThanBeta).slice(0, 5);
  text(affected.length ? affected.map((asset) => `${asset.symbol} ${pct(asset.adjustedReturn)}`).join("   ") : "No qualifying losses observed", 80, 550, 23);
  text("SOL HOURLY LOG RETURNS / EVENT WINDOW ±6H", 80, 610, 20, "#b0bfc1");
  const points = observations.filter((item) => Math.abs(item.timestamp - shock.timestamp) <= 6 * 3_600_000);
  const max = Math.max(0.01, ...points.map((point) => Math.abs(point.sol)));
  const left = 80, top = 630, width = 1440, height = 130;
  ctx.strokeStyle = "#384447";
  ctx.beginPath(); ctx.moveTo(left, top + height / 2); ctx.lineTo(left + width, top + height / 2); ctx.stroke();
  ctx.strokeStyle = "#f08078"; ctx.lineWidth = 2; ctx.beginPath();
  points.forEach((point, index) => {
    const x = left + ((point.timestamp - shock.timestamp) / 3_600_000 + 6) / 12 * width;
    const y = top + height / 2 - point.sol / max * (height / 2 - 4);
    if (index === 0 || point.timestamp - points[index - 1].timestamp !== 3_600_000) ctx.moveTo(x, y); else ctx.lineTo(x, y);
  });
  ctx.stroke();
  text("HOURLY LOG RETURNS / RESIDUAL < −2% / DESCRIPTIVE, NOT PREDICTIVE", 80, 810, 19, "#b0bfc1");
  text("Data powered by CoinGecko API  /  coingecko.com/en/api", 80, 842, 21, "#e8eeee");
  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/png"));
  if (!blob) throw new Error("Could not render the PNG bulletin.");
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = `aftershock-${new Date(shock.timestamp).toISOString().slice(0, 13).replace("T", "-")}.png`;
  anchor.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
