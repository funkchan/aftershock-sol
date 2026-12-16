"use client";

import { useState } from "react";
import type { AssetRegression, CorrelationMatrix, ReturnObservation, ShockWave } from "@/lib/contagion";
import { exportBulletinImage } from "@/lib/bulletin-image";
import { magnitudeTier, severityRamp, shockMagnitude } from "@/lib/observatory";

const pct = (value: number | null | undefined) => value == null ? "—" : `${(value * 100).toFixed(2)}%`;
const hour = (value: number) => `${new Intl.DateTimeFormat("en-US", { dateStyle: "medium", timeStyle: "short", timeZone: "UTC" }).format(value)} UTC`;

export function MagnitudeBadge({ shock, observations }: { shock: ShockWave; observations: ReturnObservation[] }) {
  const magnitude = shockMagnitude(shock, observations);
  const tier = magnitudeTier(magnitude?.value ?? null);
  const color = tier ? severityRamp[tier] : "#b0bfc1";
  return (
    <div className="magnitude-badge" style={{ borderColor: color, color }} role="img"
      aria-label={magnitude ? `Shock magnitude ${magnitude.value.toFixed(1)}, ${tier?.toLowerCase()}` : "Shock magnitude unavailable"}>
      <div className="flex items-baseline gap-2"><strong className="text-xl">M {magnitude?.value.toFixed(1) ?? "—"}</strong><span className="text-[11px] font-semibold">{tier ?? "UNAVAILABLE"}</span></div>
      <div className="magnitude-scale" aria-hidden="true">
        <span style={{ left: `${magnitude ? (magnitude.value - 1) / 8 * 100 : 0}%` }} />
      </div>
      <div className="flex justify-between text-[11px]"><span>1</span><span>9</span></div>
    </div>
  );
}

export function MagnitudeMethod({ shock, observations }: { shock: ShockWave | null; observations: ReturnObservation[] }) {
  const magnitude = shock && shockMagnitude(shock, observations);
  return <details className="method-note">
    <summary>How M is computed</summary>
    <p>M = 1 + 8 × (0.40 × D + 0.35 × Bₜ + 0.25 × Bₜ₊₁), where D = min(max(−SOL, 0) / 10%, 1). B is the share of observed tokens with residual strictly below −2% in that hour.</p>
    {magnitude ? <p>Selected event: D {magnitude.severity.toFixed(3)} · Bₜ {magnitude.primaryCount}/{magnitude.primaryTotal} · Bₜ₊₁ {magnitude.delayedCount}/{magnitude.delayedTotal} · unrounded M {magnitude.value.toFixed(4)}.</p> : <p>Magnitude requires token observations in both hours.</p>}
    <p>Rounded to one decimal before tiering: minor &lt;3, moderate 3–&lt;5, strong 5–&lt;7, severe ≥7. Illustrative index, not an earthquake magnitude.</p>
  </details>;
}

export function ShockCards({ shocks, selected, observations, showMinor, onToggleMinor, onSelect }: {
  shocks: ShockWave[]; selected: number | undefined; observations: ReturnObservation[]; showMinor: boolean; onToggleMinor: () => void; onSelect: (timestamp: number) => void;
}) {
  const visible = shocks.filter((shock) => showMinor || (magnitudeTier(shockMagnitude(shock, observations)?.value ?? null) !== "MINOR" && shockMagnitude(shock, observations) !== null));
  return <>
    <div className="flex flex-wrap items-center justify-between gap-3 px-5 pb-3 sm:px-6">
      <span className="font-mono text-xs uppercase text-muted">Detected events / {showMinor ? "all magnitudes" : "M ≥ 3.0"}</span>
      <button type="button" className="control-button" aria-pressed={showMinor} onClick={onToggleMinor}>{showMinor ? "Hide minor" : "Show minor"}</button>
    </div>
    <div className="flex gap-3 overflow-x-auto px-5 pb-5 sm:px-6" aria-label="Detected shock events">
      {visible.map((shock) => <article key={shock.timestamp} className={`min-w-[255px] border p-3 ${selected === shock.timestamp ? "border-amber bg-[#25201a]" : "border-edge bg-canvas"}`}>
        <button type="button" onClick={() => onSelect(shock.timestamp)} aria-pressed={selected === shock.timestamp} className="w-full text-left">
          <div className="font-mono text-xs text-slate-200">{hour(shock.timestamp)}</div>
          <div className="my-2 font-mono text-xs text-[#f2a59a]">SOL {pct(shock.solMove)} · {shock.residualBreadth} beyond beta</div>
          <MagnitudeBadge shock={shock} observations={observations} />
        </button>
      </article>)}
      {!visible.length && <p className="text-sm text-muted">No events at M 3.0 or above. Show minor to see other events, including unavailable magnitudes.</p>}
    </div>
  </>;
}

export function ShakeMap({ shock, observations, assets, matrix }: {
  shock: ShockWave; observations: ReturnObservation[]; assets: AssetRegression[]; matrix: CorrelationMatrix;
}) {
  const [selectedSymbol, setSelectedSymbol] = useState<string | null>(null);
  const primary = observations.find((item) => item.timestamp === shock.timestamp);
  const next = observations.find((item) => item.timestamp === shock.timestamp + 3_600_000);
  const magnitude = shockMagnitude(shock, observations);
  const groups = [
    { label: "DIRECT IMPACT · T", radius: 115, color: severityRamp.SEVERE, tokens: assets.filter((asset) => (primary?.residual[asset.symbol] ?? Infinity) < -0.02) },
    { label: "DELAYED AFTERSHOCK · T+1H", radius: 190, color: severityRamp.MODERATE, tokens: assets.filter((asset) => (primary?.residual[asset.symbol] === undefined || primary.residual[asset.symbol] >= -0.02) && (next?.residual[asset.symbol] ?? Infinity) < -0.02) },
    { label: "SHIELDED", radius: 265, color: severityRamp.MINOR, tokens: assets.filter((asset) => (primary?.residual[asset.symbol] ?? -Infinity) >= -0.02 && (next?.residual[asset.symbol] ?? -Infinity) >= -0.02) },
  ];
  const missing = assets.filter((asset) => primary?.residual[asset.symbol] === undefined || next?.residual[asset.symbol] === undefined);
  const selected = assets.find((asset) => asset.symbol === selectedSymbol);
  const row = selected ? matrix.symbols.indexOf(selected.symbol) : -1;
  const peers = row < 0 ? [] : matrix.values[row].flatMap((value, index) =>
    index !== row && value !== null ? [{ symbol: matrix.symbols[index], value }] : [],
  ).sort((a, b) => b.value - a.value).slice(0, 3);

  return <div className="grid items-center gap-5 px-4 py-5 lg:grid-cols-[minmax(0,1.1fr)_minmax(250px,0.9fr)] sm:px-6">
    <svg viewBox="0 0 680 680" className="mx-auto w-full max-w-[650px]" role="group" aria-label="Concentric blast radius map. Select a token for details.">
      <circle cx="340" cy="340" r="265" fill="#aebfc2" fillOpacity=".025" stroke={severityRamp.MINOR} strokeOpacity=".7" strokeWidth="1.5" />
      <circle cx="340" cy="340" r="190" fill="#e1bd79" fillOpacity=".035" stroke={severityRamp.MODERATE} strokeOpacity=".75" strokeWidth="1.5" />
      <circle cx="340" cy="340" r="115" fill="#f08078" fillOpacity=".05" stroke={severityRamp.SEVERE} strokeOpacity=".8" strokeWidth="1.5" />
      <path d="M340 35V645M35 340H645" stroke="#455155" strokeWidth="1" />
      <circle cx="340" cy="340" r="72" fill="#241b1b" stroke={severityRamp.SEVERE} strokeWidth="1.5" />
      <text x="340" y="316" textAnchor="middle" fill="#d2dada" fontSize="11" fontFamily="var(--font-mono)">SOL BETA SHOCK</text>
      <text x="340" y="332" textAnchor="middle" fill="#d2dada" fontSize="11" fontFamily="var(--font-mono)">EPICENTER</text>
      <text x="340" y="355" textAnchor="middle" fill="#fff" fontSize="18" fontFamily="var(--font-mono)">{pct(shock.solMove)}</text>
      <text x="340" y="376" textAnchor="middle" fill={magnitudeTier(magnitude?.value ?? null) ? severityRamp[magnitudeTier(magnitude?.value ?? null)!] : "#b0bfc1"} fontSize="15" fontFamily="var(--font-mono)">M {magnitude?.value.toFixed(1) ?? "—"}</text>
      {groups.flatMap((group) => group.tokens.map((asset, index) => {
        const angle = -Math.PI / 2 + 2 * Math.PI * index / group.tokens.length;
        const radius = group.radius + (group.tokens.length > 13 ? (index % 2 ? 18 : -10) : 0);
        const x = Number((340 + radius * Math.cos(angle)).toFixed(2));
        const y = Number((340 + radius * Math.sin(angle)).toFixed(2));
        const dual = group.radius === 115 && (next?.residual[asset.symbol] ?? Infinity) < -0.02;
        return <g key={asset.symbol} role="button" tabIndex={0} aria-label={`${asset.symbol}, ${dual ? "direct and delayed impact" : group.label}`} aria-pressed={selectedSymbol === asset.symbol}
          onClick={() => setSelectedSymbol(asset.symbol)}
          onFocus={() => setSelectedSymbol(asset.symbol)}
          onKeyDown={(event) => { if (event.key === "Enter" || event.key === " ") { event.preventDefault(); setSelectedSymbol(asset.symbol); } }}
          className="map-node">
          {selectedSymbol === asset.symbol && <path d={`M${x - 33} ${y}h7 M${x + 26} ${y}h7 M${x} ${y - 33}v7 M${x} ${y + 26}v7`} stroke="#fff" strokeWidth="2" />}
          <circle cx={x} cy={y} r="23" fill="#11161a" stroke={group.color} strokeWidth="1.5" />
          {dual && <circle cx={x} cy={y} r="26" fill="none" stroke={severityRamp.MODERATE} strokeWidth="1.5" />}
          <text className="map-node-label" x={x} y={y + 7} textAnchor="middle" fill="#f5f7f6" fontSize={asset.symbol.length >= 7 ? "16" : "22"} fontFamily="var(--font-mono)">{asset.symbol}</text>
        </g>;
      }))}
    </svg>
    <div>
      <div className="space-y-3 border-b border-edge pb-4 font-mono text-xs">
        {groups.map((group) => <div key={group.label} className="flex justify-between gap-3"><span style={{ color: group.color }}>◯ {group.label}</span><span>{group.tokens.length}</span></div>)}
        <div className="text-muted">◎ Double outline = direct and delayed impact</div>
      </div>
      <p className="mt-3 text-xs leading-5 text-muted">Direct and delayed: residual &lt; −2% in the respective hour. Dual-impact tokens appear once in the inner ring. Shielded: neither threshold breached. Descriptive, not causal.{shock.aftershockWave.solMove !== null && shock.aftershockWave.solMove > 0 ? " SOL bounced in the following hour." : ""}</p>
      {missing.length > 0 && <p className="mt-2 text-xs text-amber">Missing either hour: {missing.map((asset) => asset.symbol).join(", ")}.</p>}
      <div className="mt-5 min-h-[150px] border-l-2 border-amber bg-canvas p-4">
        {selected ? <>
          <div className="flex justify-between"><strong className="font-mono text-base text-slate-100">{selected.symbol}</strong><span className="text-xs text-muted">{selected.sector}</span></div>
          <div className="mt-3 grid grid-cols-2 gap-3 font-mono text-xs text-muted">
            <span>OLS β <b className="text-slate-200">{selected.beta.toFixed(2)}</b></span><span>R² <b className="text-slate-200">{selected.rSquared.toFixed(2)}</b></span>
            <span>T residual <b className="text-slate-200">{pct(primary?.residual[selected.symbol])}</b></span><span>T+1 residual <b className="text-slate-200">{pct(next?.residual[selected.symbol])}</b></span>
          </div>
          <p className="mt-4 font-mono text-xs uppercase text-muted">Top same-hour residual peers · all hours</p>
          <p className="mt-1 text-xs text-slate-300">{peers.length ? peers.map((peer) => `${peer.symbol} ${peer.value.toFixed(2)}`).join(" · ") : "Insufficient shared data"}</p>
        </> : <p className="text-xs leading-5 text-muted">Select a token node to inspect its SOL exposure, residual moves, and historical same-hour peers.</p>}
      </div>
    </div>
  </div>;
}

function Sparkline({ shock, observations }: { shock: ShockWave; observations: ReturnObservation[] }) {
  const points = observations.filter((item) => Math.abs(item.timestamp - shock.timestamp) <= 6 * 3_600_000);
  const max = Math.max(0.01, ...points.map((point) => Math.abs(point.sol)));
  const path = points.map((point, index) => {
    const x = (point.timestamp - shock.timestamp) / 3_600_000 * 20 + 130;
    const y = 45 - point.sol / max * 35;
    return `${index === 0 || point.timestamp - points[index - 1].timestamp !== 3_600_000 ? "M" : "L"}${x},${y}`;
  }).join(" ");
  return <svg viewBox="0 0 260 90" className="h-20 w-full" role="img" aria-label="SOL hourly log returns in the event window, six hours before and after the selected hour">
    <path d="M10 45H250" stroke="#657578" strokeWidth="1" /><path d="M130 5V85" stroke="#e1bd79" strokeWidth="1" strokeDasharray="3 3" /><path d={path} fill="none" stroke="#f08078" strokeWidth="2" />
  </svg>;
}

export function Bulletin({ shock, observations, source, refreshedAt, stale }: {
  shock: ShockWave; observations: ReturnObservation[]; source: string; refreshedAt: string; stale: boolean;
}) {
  const [status, setStatus] = useState("");
  const magnitude = shockMagnitude(shock, observations);
  const tier = magnitudeTier(magnitude?.value ?? null);
  const losses = shock.firstBlast.filter((asset) => asset.worseThanBeta).slice(0, 5);
  const bulletin = {
    title: "Aftershock / Seismic event bulletin",
    source: source === "demo" ? "DEMO SNAPSHOT — not market data" : "CoinGecko live snapshot",
    refreshedAt,
    timestamp: new Date(shock.timestamp).toISOString(),
    magnitude: magnitude?.value ?? null,
    magnitudeInputs: magnitude,
    solLogReturn: shock.solMove,
    primaryResidualLosses: shock.firstBlast.filter((asset) => asset.worseThanBeta).map(({ symbol, adjustedReturn }) => ({ symbol, adjustedReturn })),
    aftershockSolLogReturn: shock.aftershockWave.solMove,
    aftershockResidualLosses: shock.aftershockWave.assets.map(({ symbol, adjustedReturn }) => ({ symbol, adjustedReturn })),
    methodology: "Hourly log returns; residual = token return − OLS beta × SOL return. M = 1 + 8 × (0.40 × min(max(−SOL, 0)/0.10, 1) + 0.35 × primary breadth + 0.25 × next-hour breadth). Breadth is the share of observed tokens with residual < −0.02. Descriptive, not predictive.",
  };
  const markdown = [
    `# ${bulletin.title}`,
    "",
    bulletin.source,
    "",
    `- Event: ${hour(shock.timestamp)}`,
    `- Shock magnitude: ${magnitude ? `M ${magnitude.value.toFixed(1)} ${tier}` : "unavailable"}`,
    `- SOL at T: ${pct(shock.solMove)}`,
    `- Primary residual losses >2%: ${magnitude ? `${magnitude.primaryCount}/${magnitude.primaryTotal}` : "unavailable"}`,
    `- Worst at T: ${losses.map((asset) => `${asset.symbol} ${pct(asset.adjustedReturn)}`).join(", ") || "none observed"}`,
    `- SOL at T+1h: ${pct(shock.aftershockWave.solMove)}`,
    `- Delayed residual losses >2%: ${magnitude ? `${magnitude.delayedCount}/${magnitude.delayedTotal}` : "unavailable"}`,
    `- Refreshed: ${hour(Date.parse(refreshedAt))}`,
    "",
    bulletin.methodology,
    "",
    "[Data powered by CoinGecko API](https://www.coingecko.com/en/api).",
  ].join("\n");
  async function copy() {
    try { await navigator.clipboard.writeText(markdown); setStatus("Markdown copied."); }
    catch { setStatus("Clipboard unavailable. Use JSON export or print."); }
  }
  function download() {
    const url = URL.createObjectURL(new Blob([JSON.stringify(bulletin, null, 2)], { type: "application/json" }));
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = `aftershock-${new Date(shock.timestamp).toISOString().slice(0, 13).replace("T", "-")}.json`;
    anchor.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    setStatus("JSON exported.");
  }
  async function png() {
    try { await document.fonts.ready; await exportBulletinImage(shock, observations, source, stale); setStatus("PNG exported at 1600 × 900."); }
    catch (error) { setStatus(error instanceof Error ? error.message : "PNG export failed."); }
  }
  return <section className="bulletin mt-5 border border-edge bg-panel p-5 sm:p-8">
    <div className="bulletin-head flex flex-wrap items-start justify-between gap-4">
      <div><div className="font-mono text-xs uppercase tracking-wider text-amber">Aftershock / seismic event bulletin</div><h2 className="mt-2 text-2xl">SOL beta shock epicenter</h2><p className="mt-1 text-sm text-muted">{hour(shock.timestamp)} · refreshed {hour(Date.parse(refreshedAt))}</p><p className="mt-2 font-mono text-xs text-amber">{bulletin.source}</p></div>
      <div className="bulletin-hero" style={{ color: tier ? severityRamp[tier] : "#b0bfc1" }}><strong>M {magnitude?.value.toFixed(1) ?? "—"}</strong><span>{tier ?? "UNAVAILABLE"}</span></div>
    </div>
    <div className="bulletin-metrics mt-5 grid grid-cols-2 gap-4 border-y border-edge py-4 sm:grid-cols-4">
      {[["SOL / T", pct(shock.solMove)], ["First blast / T", magnitude ? `${magnitude.primaryCount} / ${magnitude.primaryTotal}` : "—"], ["SOL / T+1h", pct(shock.aftershockWave.solMove)], ["Aftershock / T+1h", magnitude ? `${magnitude.delayedCount} / ${magnitude.delayedTotal}` : "—"]].map(([label, value]) => <div key={label}><div className="font-mono text-xs uppercase text-muted">{label}</div><div className="mt-1 font-mono text-xl">{value}</div></div>)}
    </div>
    <div className="bulletin-detail grid gap-4 py-4 sm:grid-cols-2">
      <div><h3 className="font-mono text-xs uppercase text-muted">Most affected / T residual</h3><p className="mt-2 text-sm">{losses.length ? losses.map((asset) => `${asset.symbol} ${pct(asset.adjustedReturn)}`).join(" · ") : "No qualifying losses observed"}</p></div>
      <div><h3 className="font-mono text-xs uppercase text-muted">SOL / event window ±6h</h3><Sparkline shock={shock} observations={observations} /></div>
    </div>
    <p className="bulletin-foot text-xs leading-5 text-muted">Hourly log returns · breadth: observed tokens &gt;2% below SOL beta · descriptive, not predictive.<br /><a className="font-semibold underline underline-offset-4" href="https://www.coingecko.com/en/api" target="_blank" rel="noopener noreferrer">Data powered by CoinGecko API</a></p>
    <div className="no-print mt-4 flex flex-wrap gap-2">
      <button type="button" onClick={() => void copy()} className="control-button">Copy shock bulletin</button>
      <button type="button" onClick={download} className="control-button">Export JSON</button>
      <button type="button" onClick={() => void png()} className="control-button">Export PNG</button>
      <button type="button" onClick={() => window.print()} className="control-button">Print event card</button>
    </div>
    <p className="no-print mt-2 min-h-4 text-xs text-amber" role="status">{status}</p>
  </section>;
}
