"use client";

import { useState } from "react";
import type { AssetRegression, CorrelationMatrix, ReturnObservation, ShockWave } from "@/lib/contagion";
import { shockMagnitude } from "@/lib/observatory";

const pct = (value: number | null | undefined) => value == null ? "—" : `${(value * 100).toFixed(2)}%`;
const hour = (value: number) => `${new Date(value).toISOString().slice(0, 16).replace("T", " ")} UTC`;

export function MagnitudeBadge({ shock, observations }: { shock: ShockWave; observations: ReturnObservation[] }) {
  const magnitude = shockMagnitude(shock, observations);
  return (
    <details className="magnitude-details relative">
      <summary className="cursor-pointer list-none border border-amber/40 bg-amber/10 px-2 py-1 font-mono text-sm text-amber" aria-label="Show shock magnitude formula">
        M {magnitude ? magnitude.value.toFixed(1) : "—"} <span className="text-[9px]">ⓘ</span>
      </summary>
      <div className="absolute right-0 z-30 mt-2 w-72 border border-[#6e5940] bg-[#10181a] p-4 text-left text-xs leading-5 text-slate-300 shadow-xl">
        <strong className="block text-amber">Shock Magnitude / illustrative index</strong>
        <p>M = 1 + 8 × (0.40 × D + 0.35 × Bₜ + 0.25 × Bₜ₊₁)</p>
        <p>D = min(max(−SOL, 0) / 10%, 1). B = observed tokens with residual &lt; −2% / observed tokens in that hour.</p>
        {magnitude ? <p className="mt-2 text-slate-100">D {magnitude.severity.toFixed(3)} · Bₜ {magnitude.primaryCount}/{magnitude.primaryTotal} · Bₜ₊₁ {magnitude.delayedCount}/{magnitude.delayedTotal}<br />Unrounded M {magnitude.value.toFixed(4)}; badge rounded to one decimal.</p>
          : <p className="mt-2 text-amber">Unavailable: both hours need token observations.</p>}
        <p className="mt-2 text-muted">Hourly log returns. Descriptive only; not a physical earthquake scale.</p>
      </div>
    </details>
  );
}

export function ShockCards({ shocks, selected, observations, onSelect }: {
  shocks: ShockWave[]; selected: number | undefined; observations: ReturnObservation[]; onSelect: (timestamp: number) => void;
}) {
  return (
    <div className="flex gap-2 overflow-x-auto px-5 pb-5 sm:px-6" aria-label="Detected shock events">
      {shocks.map((shock) => (
        <article key={shock.timestamp} className={`min-w-[220px] border p-3 ${selected === shock.timestamp ? "border-amber/60 bg-amber/5" : "border-edge bg-[#0a1114]"}`}>
          <div className="flex items-start justify-between gap-2">
            <button type="button" onClick={() => onSelect(shock.timestamp)} aria-pressed={selected === shock.timestamp} className="text-left font-mono text-[10px] leading-5 text-slate-200 hover:text-amber">
              {hour(shock.timestamp)}<br /><span className="text-[#ee8879]">SOL {pct(shock.solMove)}</span>
            </button>
            <MagnitudeBadge shock={shock} observations={observations} />
          </div>
          <div className="mt-2 font-mono text-[9px] uppercase text-muted">{shock.residualBreadth} tokens beyond beta</div>
        </article>
      ))}
    </div>
  );
}

export function ShakeMap({ shock, observations, assets, matrix }: {
  shock: ShockWave; observations: ReturnObservation[]; assets: AssetRegression[]; matrix: CorrelationMatrix;
}) {
  const [selectedSymbol, setSelectedSymbol] = useState<string | null>(null);
  const primary = observations.find((item) => item.timestamp === shock.timestamp);
  const next = observations.find((item) => item.timestamp === shock.timestamp + 3_600_000);
  const magnitude = shockMagnitude(shock, observations);
  const groups = [
    { label: "Direct impact", radius: 90, color: "#f0806e", tokens: assets.filter((asset) => (primary?.residual[asset.symbol] ?? Infinity) < -0.02) },
    { label: "Delayed aftershock", radius: 155, color: "#efb867", tokens: assets.filter((asset) => (next?.residual[asset.symbol] ?? Infinity) < -0.02) },
    { label: "Shielded / isolated", radius: 220, color: "#a7bdac", tokens: assets.filter((asset) => (primary?.residual[asset.symbol] ?? -Infinity) >= -0.02 && (next?.residual[asset.symbol] ?? -Infinity) >= -0.02) },
  ];
  const missing = assets.filter((asset) => primary?.residual[asset.symbol] === undefined || next?.residual[asset.symbol] === undefined);
  const selected = assets.find((asset) => asset.symbol === selectedSymbol);
  const row = selected ? matrix.symbols.indexOf(selected.symbol) : -1;
  const peers = row < 0 ? [] : matrix.values[row].flatMap((value, index) =>
    index !== row && value !== null ? [{ symbol: matrix.symbols[index], value }] : [],
  ).sort((a, b) => b.value - a.value).slice(0, 3);

  return (
    <div className="grid items-center gap-4 px-5 py-5 lg:grid-cols-[minmax(0,1.1fr)_minmax(220px,0.9fr)] sm:px-6">
      <svg viewBox="0 0 540 540" className="mx-auto w-full max-w-[500px]" role="group" aria-label="Concentric blast radius map. Select a token for details.">
        {[220, 155, 90].map((radius) => <circle key={radius} cx="270" cy="270" r={radius} fill="none" stroke="#384643" strokeWidth="1" strokeDasharray="3 6" />)}
        <path d="M270 25V515M25 270H515" stroke="#263431" strokeWidth="1" />
        <circle cx="270" cy="270" r="52" fill="#291b19" stroke="#ee8879" />
        <text x="270" y="258" textAnchor="middle" fill="#9ba8a0" fontSize="10" fontFamily="monospace">SOL / EPICENTER</text>
        <text x="270" y="278" textAnchor="middle" fill="#f3ddd0" fontSize="16" fontFamily="monospace">{pct(shock.solMove)}</text>
        <text x="270" y="296" textAnchor="middle" fill="#efb867" fontSize="13" fontFamily="monospace">M {magnitude?.value.toFixed(1) ?? "—"}</text>
        {groups.flatMap((group) => group.tokens.map((asset, index) => {
          const angle = -Math.PI / 2 + 2 * Math.PI * index / group.tokens.length;
          const x = 270 + group.radius * Math.cos(angle);
          const y = 270 + group.radius * Math.sin(angle);
          return <g key={`${group.label}-${asset.symbol}`} role="button" tabIndex={0} aria-label={`${asset.symbol}, ${group.label}`} aria-pressed={selectedSymbol === asset.symbol}
            onClick={() => setSelectedSymbol(asset.symbol)}
            onKeyDown={(event) => { if (event.key === "Enter" || event.key === " ") { event.preventDefault(); setSelectedSymbol(asset.symbol); } }}
            className="cursor-pointer">
            <circle cx={x} cy={y} r={selectedSymbol === asset.symbol ? 16 : 12} fill="#111b1b" stroke={group.color} strokeWidth={selectedSymbol === asset.symbol ? 2 : 1} />
            <text x={x} y={y + 3} textAnchor="middle" fill={group.color} fontSize={asset.symbol.length > 5 ? 6 : 8} fontFamily="monospace">{asset.symbol}</text>
          </g>;
        }))}
      </svg>
      <div>
        <div className="space-y-2 border-b border-edge pb-4 font-mono text-[10px] uppercase tracking-wider">
          {groups.map((group) => <div key={group.label} className="flex justify-between gap-3"><span style={{ color: group.color }}>◯ {group.label}</span><span className="text-muted">{group.tokens.length}</span></div>)}
        </div>
        <p className="mt-3 text-[11px] leading-5 text-muted">Direct: residual &lt; −2% at T. Delayed: residual &lt; −2% at T+1h. Tokens can appear in both rings. Outer: neither threshold breached. Descriptive, not causal.{shock.aftershockWave.solMove !== null && shock.aftershockWave.solMove > 0 ? " SOL bounced in the following hour." : ""}</p>
        {missing.length > 0 && <p className="mt-2 text-[11px] text-amber">Insufficient observations for classification: {missing.map((asset) => asset.symbol).join(", ")}.</p>}
        <div className="mt-5 min-h-[150px] border border-edge bg-[#0a1114] p-4">
          {selected ? <>
            <div className="flex justify-between"><strong className="font-mono text-sm text-slate-100">{selected.symbol}</strong><span className="text-xs text-muted">{selected.sector}</span></div>
            <div className="mt-3 grid grid-cols-2 gap-3 font-mono text-[10px] text-muted">
              <span>OLS β <b className="text-slate-200">{selected.beta.toFixed(2)}</b></span><span>R² <b className="text-slate-200">{selected.rSquared.toFixed(2)}</b></span>
              <span>T residual <b className="text-slate-200">{pct(primary?.residual[selected.symbol])}</b></span><span>T+1 residual <b className="text-slate-200">{pct(next?.residual[selected.symbol])}</b></span>
            </div>
            <p className="mt-4 font-mono text-[9px] uppercase text-muted">Top same-hour residual peers · all hours</p>
            <p className="mt-1 text-xs text-slate-300">{peers.length ? peers.map((peer) => `${peer.symbol} ${peer.value.toFixed(2)}`).join(" · ") : "Insufficient shared data"}</p>
          </> : <p className="text-xs leading-5 text-muted">Select a token node to inspect its SOL exposure, residual moves, and historical same-hour peers.</p>}
        </div>
      </div>
    </div>
  );
}

export function Bulletin({ shock, observations, source, refreshedAt }: {
  shock: ShockWave; observations: ReturnObservation[]; source: string; refreshedAt: string;
}) {
  const [status, setStatus] = useState("");
  const magnitude = shockMagnitude(shock, observations);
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
  const markdown = `# ${bulletin.title}\n\n${bulletin.source}\n\n- Event: ${hour(shock.timestamp)}\n- Shock magnitude: ${magnitude ? `M ${magnitude.value.toFixed(1)}` : "unavailable"}\n- SOL at T: ${pct(shock.solMove)}\n- Primary residual losses >2%: ${magnitude ? `${magnitude.primaryCount}/${magnitude.primaryTotal}` : "unavailable"}\n- Worst at T: ${bulletin.primaryResidualLosses.slice(0, 3).map((asset) => `${asset.symbol} ${pct(asset.adjustedReturn)}`).join(", ") || "none observed"}\n- SOL at T+1h: ${pct(shock.aftershockWave.solMove)}\n- Delayed residual losses >2%: ${magnitude ? `${magnitude.delayedCount}/${magnitude.delayedTotal}` : "unavailable"}\n- Refreshed: ${refreshedAt}\n\n${bulletin.methodology}\n\nData powered by CoinGecko API.`;
  async function copy() {
    try {
      await navigator.clipboard.writeText(markdown);
      setStatus("Markdown copied.");
    } catch {
      setStatus("Clipboard unavailable. Use JSON export or your browser's print function.");
    }
  }
  function download() {
    const url = URL.createObjectURL(new Blob([JSON.stringify(bulletin, null, 2)], { type: "application/json" }));
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = `aftershock-${new Date(shock.timestamp).toISOString().slice(0, 13).replace("T", "-")}.json`;
    anchor.click();
    URL.revokeObjectURL(url);
    setStatus("JSON exported.");
  }
  return (
    <section className="bulletin mt-5 border border-[#665440] bg-[#111819] p-5 sm:p-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div><div className="font-mono text-[10px] uppercase tracking-[0.18em] text-amber">Aftershock / seismic event bulletin</div><h2 className="mt-2 text-xl text-slate-100">{hour(shock.timestamp)}</h2><p className="mt-1 text-xs text-muted">{bulletin.source} · refreshed {refreshedAt}</p></div>
        <MagnitudeBadge shock={shock} observations={observations} />
      </div>
      <div className="mt-5 grid grid-cols-2 gap-4 border-y border-edge py-4 sm:grid-cols-4">
        {[["SOL / T", pct(shock.solMove)], ["Primary breadth", magnitude ? `${magnitude.primaryCount} / ${magnitude.primaryTotal}` : "—"], ["SOL / T+1h", pct(shock.aftershockWave.solMove)], ["Aftershock breadth", magnitude ? `${magnitude.delayedCount} / ${magnitude.delayedTotal}` : "—"]].map(([label, value]) => <div key={label}><div className="font-mono text-[9px] uppercase text-muted">{label}</div><div className="mt-1 font-mono text-lg text-slate-100">{value}</div></div>)}
      </div>
      <p className="mt-3 text-[11px] leading-5 text-muted">Hourly log returns · breadth: observed tokens &gt;2% below SOL beta · descriptive, not predictive. Data powered by CoinGecko API.</p>
      <div className="no-print mt-4 flex flex-wrap gap-2">
        <button type="button" onClick={() => void copy()} className="border border-amber/50 bg-amber/10 px-3 py-2 font-mono text-[10px] uppercase text-amber">Copy shock bulletin</button>
        <button type="button" onClick={download} className="border border-edge px-3 py-2 font-mono text-[10px] uppercase text-slate-300">Export JSON</button>
        <button type="button" onClick={() => window.print()} className="border border-edge px-3 py-2 font-mono text-[10px] uppercase text-slate-300">Print event card</button>
      </div>
      <p className="no-print mt-2 min-h-4 text-xs text-amber" role="status">{status}</p>
    </section>
  );
}
