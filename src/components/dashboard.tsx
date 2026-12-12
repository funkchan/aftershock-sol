"use client";

import { useMemo, useRef, useState } from "react";
import {
  Activity, AudioLines, ChevronDown, CircleHelp, Crosshair, ExternalLink, Radio, Waves,
} from "lucide-react";
import {
  Area, CartesianGrid, ComposedChart, ReferenceArea, ReferenceLine, ResponsiveContainer,
  Tooltip, XAxis, YAxis,
} from "recharts";
import type { CorrelationMatrix, ShockWave } from "@/lib/contagion";
import type { SeismographResponse } from "@/lib/seismograph";
import { Bulletin, MagnitudeBadge, ShakeMap, ShockCards } from "@/components/observatory";

type ReturnMode = "raw" | "residual";
type CorrelationWindow = "allHours" | "drawdownHours";
const mono = "font-mono text-[10px] uppercase tracking-[0.14em]";

function formatHour(timestamp: number, local = false): string {
  return new Intl.DateTimeFormat("en-US", {
    timeZone: local ? undefined : "UTC",
    year: "numeric",
    month: "short",
    day: "2-digit",
    hour: "2-digit",
    hour12: false,
    ...(local ? { timeZoneName: "short" as const } : {}),
  }).format(new Date(timestamp));
}

function formatRefresh(timestamp: number, local = false): string {
  return new Intl.DateTimeFormat("en-US", {
    timeZone: local ? undefined : "UTC",
    year: "numeric",
    month: "short",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hour12: false,
    timeZoneName: "short",
  }).format(new Date(timestamp));
}

function percent(value: number | null | undefined): string {
  return value === null || value === undefined ? "—" : `${(value * 100).toFixed(2)}%`;
}

function PanelHeading({ index, title, detail }: { index: string; title: string; detail: string }) {
  return (
    <div className="flex items-start justify-between gap-4 border-b border-edge px-5 py-5 sm:px-6">
      <div>
        <div className={`${mono} mb-2 text-muted`}><span className="mr-2 text-acid">{index}</span> / {detail}</div>
        <h2 className="text-[17px] font-medium tracking-tight text-slate-100">{title}</h2>
      </div>
      <Crosshair size={15} className="mt-1 shrink-0 text-[#596965]" />
    </div>
  );
}

function Metric({ label, value, note, accent }: { label: string; value: string; note: string; accent?: string }) {
  return (
    <div className="min-w-0 border-edge px-5 py-4 sm:px-6">
      <div className={`${mono} text-muted`}>{label}</div>
      <div className={`mt-2 font-mono text-xl tracking-tight ${accent ?? "text-slate-100"}`}>{value}</div>
      <div className="mt-1 text-[11px] text-[#71807e]">{note}</div>
    </div>
  );
}

function Toggle<T extends string>({ value, options, onChange }: {
  value: T;
  options: { value: T; label: string }[];
  onChange: (value: T) => void;
}) {
  return (
    <div className="inline-flex border border-edge p-0.5" role="group">
      {options.map((option) => (
        <button key={option.value} type="button" onClick={() => onChange(option.value)}
          aria-pressed={value === option.value}
          className={`px-2.5 py-1.5 font-mono text-[9px] uppercase tracking-wider transition ${value === option.value ? "bg-[#28332b] text-acid" : "text-muted hover:text-slate-100"}`}>
          {option.label}
        </button>
      ))}
    </div>
  );
}

function correlationStyle(value: number | null) {
  if (value === null) return { backgroundColor: "#151d1d", color: "#67716d" };
  const strength = Math.min(1, Math.abs(value));
  const base = [26, 35, 36];
  const target = value < 0 ? [202, 93, 79] : [102, 166, 152];
  const rgb = base.map((channel, index) => Math.round(channel + (target[index] - channel) * strength));
  return {
    backgroundColor: `rgb(${rgb.join(",")})`,
    color: Math.abs(value) > 0.62 ? "#0b1110" : "#c8d2c9",
  };
}

function ClusterHeatmap({ matrix, assets }: { matrix: CorrelationMatrix; assets: SeismographResponse["assets"] }) {
  const [highlight, setHighlight] = useState<{ row: number; col: number } | null>(null);
  const sectorOrder = ["DeFi", "Meme", "AI"];
  const indices = matrix.symbols.map((_, index) => index).sort((a, b) =>
    sectorOrder.indexOf(assets.find((asset) => asset.symbol === matrix.symbols[a])?.sector ?? "")
    - sectorOrder.indexOf(assets.find((asset) => asset.symbol === matrix.symbols[b])?.sector ?? ""));
  const symbols = indices.map((index) => matrix.symbols[index]);
  const minWidth = 34 + matrix.symbols.length * 19;
  return (
    <div className="overflow-x-auto pb-2" aria-label="Same-hour SOL-adjusted correlation matrix">
      <div className="grid gap-[3px]" style={{
        minWidth,
        gridTemplateColumns: `34px repeat(${matrix.symbols.length}, minmax(16px, 1fr))`,
      }}>
        <div />
        {symbols.map((symbol) => <div key={symbol} title={`${symbol} · ${assets.find((asset) => asset.symbol === symbol)?.sector}`} className="flex items-end justify-center pb-1 font-mono text-[8px] text-muted">{symbol}</div>)}
        {symbols.map((symbol, row) => (
          <div key={symbol} className="contents">
            <div title={assets.find((asset) => asset.symbol === symbol)?.sector} className="flex items-center font-mono text-[8px] text-muted">{symbol}</div>
            {indices.map((originalCol, col) => {
              const value = matrix.values[indices[row]][originalCol];
              return <div key={`${symbol}-${symbols[col]}`} title={`${symbol} / ${symbols[col]}: ${value?.toFixed(2) ?? "insufficient data"}`}
                onMouseEnter={() => setHighlight({ row, col })} onMouseLeave={() => setHighlight(null)}
                style={{ ...correlationStyle(value), opacity: highlight && highlight.row !== row && highlight.col !== col ? 0.4 : 1 }}
                className="flex aspect-square items-center justify-center font-mono text-[7px] sm:text-[8px]">
                {value === null ? "—" : value.toFixed(1)}
              </div>;
            })}
          </div>
        ))}
      </div>
    </div>
  );
}

function AssetMove({ asset }: { asset: ShockWave["firstBlast"][number] }) {
  return (
    <div className="grid grid-cols-[48px_1fr_auto] items-center gap-2 border-b border-edge/70 py-2 last:border-0">
      <span className="font-mono text-[10px] text-slate-200">{asset.symbol}</span>
      <span className={`w-fit border px-1.5 py-0.5 font-mono text-[8px] uppercase ${asset.sector === "DeFi" ? "border-sky-900/80 text-sky-300" : asset.sector === "Meme" ? "border-amber-900/80 text-amber-300" : "border-violet-900/80 text-violet-300"}`}>{asset.sector}</span>
      <span className={`text-right font-mono text-[10px] ${asset.worseThanBeta ? "text-[#f18a72]" : "text-[#aebbb0]"}`}>
        {percent(asset.rawReturn)} <span className="text-muted">/ {percent(asset.adjustedReturn)}</span>
      </span>
    </div>
  );
}

function ShockBreakdown({ shock }: { shock: ShockWave | null }) {
  if (!shock) return <p className="p-6 text-sm text-muted">No hourly observation is available for this selection.</p>;
  const firstBlastWorst = shock.firstBlast.slice(0, 6);
  const delayedDamage = shock.aftershockWave.assets.slice(0, 6);
  return (
    <>
      <div className="grid divide-y divide-edge lg:grid-cols-2 lg:divide-x lg:divide-y-0">
        <div className="px-5 py-5 sm:px-6">
          <div className="mb-1 flex items-center justify-between gap-3">
            <h3 className="font-medium text-slate-100">First Blast <span className="font-mono text-acid">(T)</span></h3>
            <span className="font-mono text-xs text-[#ee8879]">SOL {percent(shock.solMove)}</span>
          </div>
          <p className="mb-3 text-[11px] text-muted">Raw return <span className="text-muted">/ SOL-adjusted residual</span></p>
          {firstBlastWorst.length ? <div className="max-h-[360px] overflow-y-auto pr-2">{shock.firstBlast.map((asset) => <AssetMove key={asset.symbol} asset={asset} />)}</div> : <p className="py-3 text-xs text-muted">No shared token observations at this hour.</p>}
          <div className="mt-3 font-mono text-[9px] uppercase tracking-wider text-muted">{shock.residualBreadth} tokens fell &gt;2% beyond SOL beta</div>
        </div>
        <div className="px-5 py-5 sm:px-6">
          <div className="mb-1 flex items-center justify-between gap-3">
            <h3 className="font-medium text-slate-100">Aftershock Wave <span className="font-mono text-amber">(T+1h)</span></h3>
            <span className="font-mono text-xs text-[#ee8879]">SOL {percent(shock.aftershockWave.solMove)}</span>
          </div>
          <p className="mb-3 text-[11px] text-muted">Next hourly close · descriptive follow-through only</p>
          {delayedDamage.length ? delayedDamage.map((asset) => <AssetMove key={asset.symbol} asset={asset} />) : <p className="py-3 text-xs text-[#9aa89e]">{shock.aftershockWave.solMove === null ? "Next-hour observations are unavailable." : "No observed tokens showed residual damage greater than 2% in the next hour."}</p>}
          <div className="mt-3 font-mono text-[9px] uppercase tracking-wider text-muted">{shock.aftershockWave.assets.length} delayed residual losses &gt;2%</div>
        </div>
      </div>
    </>
  );
}

export function Dashboard({ initialData }: { initialData: SeismographResponse }) {
  const [data, setData] = useState(initialData);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [returnMode, setReturnMode] = useState<ReturnMode>("residual");
  const [correlationWindow, setCorrelationWindow] = useState<CorrelationWindow>("allHours");
  const [scrubHour, setScrubHour] = useState(initialData.selectedShock?.timestamp ?? initialData.windowEnd);
  const requestId = useRef(0);

  async function selectHour(timestamp: number) {
    const id = ++requestId.current;
    setLoading(true);
    setError("");
    try {
      const response = await fetch(`/api/seismograph?hour=${timestamp}`);
      if (!response.ok) throw new Error("Could not load the selected UTC hour.");
      const next: SeismographResponse = await response.json();
      if (id !== requestId.current) return;
      setData(next);
      if (next.selectedShock) setScrubHour(next.selectedShock.timestamp);
    } catch (caught) {
      if (id === requestId.current) setError(caught instanceof Error ? caught.message : "Could not load the selected UTC hour.");
    } finally {
      if (id === requestId.current) setLoading(false);
    }
  }

  const observations = data.observations;
  const chartData = useMemo(() => observations.map((observation) => {
    const values = Object.values(returnMode === "raw" ? observation.raw : observation.residual);
    return {
      timestamp: observation.timestamp,
      sol: observation.sol * 100,
      assets: values.length ? values.reduce((sum, value) => sum + value, 0) / values.length * 100 : null,
      breadth: observation.breadth,
    };
  }), [observations, returnMode]);
  const matrix = returnMode === "raw"
    ? data.rawCorrelations[correlationWindow]
    : data.residualCorrelations[correlationWindow];
  const selectedShock = data.selectedShock;
  const worstSolHour = observations.reduce((worst, item) => item.sol < worst ? item.sol : worst, 0);
  const averageBeta = data.assets.length
    ? data.assets.reduce((sum, asset) => sum + asset.beta, 0) / data.assets.length
    : 0;
  const averageR2 = data.assets.length
    ? data.assets.reduce((sum, asset) => sum + asset.rSquared, 0) / data.assets.length
    : 0;
  const sourceIsLive = data.source === "live";
  const shockEvents = [...data.shocks].sort((a, b) => b.score - a.score);
  const selectedEventId = String(selectedShock?.timestamp ?? "");

  return (
    <div className="min-h-screen bg-canvas text-slate-200">
      <header className="border-b border-edge">
        <div className="mx-auto flex h-[68px] max-w-[1512px] items-center justify-between px-5 sm:px-9 lg:px-14">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 items-center justify-center border border-acid/50 bg-acid/10 text-acid"><AudioLines size={21} strokeWidth={2} /></div>
            <div>
              <div className="text-[15px] font-bold tracking-[0.15em] text-slate-100">AFTERSHOCK<span className="text-acid">.</span></div>
              <div className="font-mono text-[8px] uppercase tracking-[0.2em] text-muted">Solana market intelligence</div>
            </div>
          </div>
          <div className="flex items-center gap-4 sm:gap-8">
            <div className="hidden items-center gap-2 font-mono text-[10px] uppercase tracking-widest text-[#a7b3a8] sm:flex"><span className="h-1.5 w-1.5 rounded-full bg-acid" /> System online</div>
            <span className="border border-edge px-2.5 py-1.5 font-mono text-[9px] uppercase tracking-wider text-muted">Post-mortem / 14d</span>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-[1512px] px-5 pb-12 pt-9 sm:px-9 lg:px-14 lg:pt-12">
        <div className="mb-8 flex flex-wrap items-end justify-between gap-5">
          <div>
            <div className={`${mono} mb-3 flex items-center gap-2 text-acid`}><span className="h-1.5 w-1.5 bg-acid" /> Solana ecosystem / Event analysis</div>
            <h1 className="text-[32px] font-medium leading-tight tracking-[-0.045em] text-[#f0f3ed] sm:text-[42px]">Solana Market Seismograph<span className="text-amber">.</span></h1>
            <p className="mt-3 max-w-xl text-sm leading-6 text-[#8b9995]">An observatory for market shocks. Trace the primary impact at T and its aftershock at T+1h.</p>
          </div>
          <div className="flex items-center gap-3 border border-edge bg-panel px-3 py-2.5">
            <span className={`h-2 w-2 rounded-full ${sourceIsLive ? "bg-acid shadow-[0_0_10px_#d8f36a]" : "bg-amber"}`} />
            <div>
              <div className={`font-mono text-[10px] font-bold tracking-wider ${sourceIsLive ? "text-acid" : "text-amber"}`}>{sourceIsLive ? "LIVE COINGECKO" : "DEMO SNAPSHOT"}</div>
              <div className="mt-1 font-mono text-[9px] text-muted">Refreshed {formatRefresh(Date.parse(data.refreshedAt))} · {formatRefresh(Date.parse(data.refreshedAt), true)} local</div>
            </div>
          </div>
        </div>

        <div className="mb-5 flex flex-wrap items-center justify-between gap-4 border border-edge bg-[#101719] px-5 py-4">
          <div className="flex min-w-0 flex-wrap items-center gap-x-6 gap-y-3">
            <div className={`${mono} flex items-center gap-2 text-muted`}><Crosshair size={14} className="text-acid" /> Detected shock hour</div>
            <div className="hidden h-8 w-px bg-edge sm:block" />
            <div className="relative">
              <label htmlFor="event" className="sr-only">Select detected shock hour</label>
              <select id="event" value={selectedEventId} disabled={loading} onChange={(event) => void selectHour(Number(event.target.value))}
                className="max-w-[310px] cursor-pointer appearance-none bg-transparent pr-7 text-sm font-medium text-slate-100 outline-none focus-visible:ring-1 focus-visible:ring-acid disabled:opacity-50">
                {selectedShock && !shockEvents.some((shock) => shock.timestamp === selectedShock.timestamp) && <option value={selectedShock.timestamp} className="bg-panel">{formatHour(selectedShock.timestamp)} UTC · inspected hour</option>}
                {shockEvents.map((shock) => <option key={shock.timestamp} value={shock.timestamp} className="bg-panel">{formatHour(shock.timestamp)} UTC · SOL {percent(shock.solMove)} · {shock.residualBreadth} residual shocks</option>)}
              </select>
              <ChevronDown size={15} className="pointer-events-none absolute right-0 top-0.5 text-muted" />
            </div>
          </div>
          <div className={`${mono} flex items-center gap-2 ${sourceIsLive ? "text-acid" : "text-amber"}`}><span className="h-1.5 w-1.5 rounded-full bg-current" /> {sourceIsLive ? `${data.assets.length} assets · live` : "Illustrative fallback"}</div>
        </div>
        {error && <p role="alert" className="mb-5 border border-red-900 bg-red-950/30 px-4 py-3 text-sm text-red-300">{error}</p>}

        <section className="mb-5 border border-edge bg-panel">
          <PanelHeading index="01" detail="Hourly UTC closes · 14 day window" title="Drum recorder / seismogram" />
          <div className="flex flex-wrap items-center justify-between gap-3 px-5 pt-5 sm:px-6">
            <div><div className="text-sm text-[#d9e0d9]">Same-hour returns</div><div className="mt-1 text-xs text-muted">{returnMode === "raw" ? "Raw token return vs. SOL" : "OLS SOL-beta-adjusted residual return"}</div></div>
            <Toggle value={returnMode} onChange={setReturnMode} options={[{ value: "raw", label: "Raw Returns" }, { value: "residual", label: "SOL-Adjusted" }]} />
          </div>
          <div className="seismogram relative mx-5 mt-5 h-[280px] pr-4 pt-5 sm:mx-6 sm:h-[320px]" tabIndex={0} role="group" aria-label="Hourly returns seismogram. Use left and right arrow keys to inspect adjacent observations."
            onKeyDown={(event) => {
              if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
              event.preventDefault();
              const index = observations.findIndex((item) => item.timestamp === (selectedShock?.timestamp ?? scrubHour));
              const next = observations[Math.max(0, Math.min(observations.length - 1, index + (event.key === "ArrowRight" ? 1 : -1)))];
              if (next) void selectHour(next.timestamp);
            }}>
            <ResponsiveContainer width="100%" height="100%">
              <ComposedChart data={chartData} margin={{ top: 10, right: 8, left: -12, bottom: 0 }}>
                <CartesianGrid stroke="#283632" strokeOpacity={0.65} />
                <XAxis dataKey="timestamp" tickFormatter={(value: number) => new Date(value).toLocaleDateString(undefined, { month: "short", day: "numeric", timeZone: "UTC" })}
                  tick={{ fill: "#71807c", fontSize: 10, fontFamily: "monospace" }} axisLine={false} tickLine={false} minTickGap={45} dy={10} />
                <YAxis tickFormatter={(value: number) => `${value.toFixed(0)}%`} tick={{ fill: "#71807c", fontSize: 10, fontFamily: "monospace" }} axisLine={false} tickLine={false} />
                <Tooltip cursor={{ stroke: "#d8c49b", strokeWidth: 1, strokeDasharray: "2 4" }} labelFormatter={(value) => `${formatHour(Number(value))} UTC`} formatter={(value, name) => [`${Number(value).toFixed(2)}%`, name]}
                  contentStyle={{ background: "#111a1b", border: "1px solid #35433e", fontSize: 11, fontFamily: "monospace" }} labelStyle={{ color: "#b2beb4" }} />
                {selectedShock && <ReferenceArea x1={selectedShock.timestamp} x2={selectedShock.timestamp + 3_600_000} fill="#e36b5f" fillOpacity={0.23} />}
                {selectedShock && <ReferenceArea x1={selectedShock.timestamp + 3_600_000} x2={selectedShock.timestamp + 7_200_000} fill="#efb867" fillOpacity={0.19} />}
                {selectedShock && <ReferenceLine x={selectedShock.timestamp} stroke="#d8f36a" strokeDasharray="3 4" />}
                <Area type="monotone" dataKey="assets" name={returnMode === "raw" ? "Mean raw token return" : "Mean SOL-adjusted return"}
                  stroke="#dd9f59" strokeWidth={1.4} fill="none" connectNulls={false} dot={false} />
                <Area type="monotone" dataKey="sol" name="SOL return" stroke="#ee776e" strokeWidth={1.8} fill="none" connectNulls={false} dot={false} />
              </ComposedChart>
            </ResponsiveContainer>
            <div className="absolute left-[48px] right-6 top-1 h-4" aria-label="Shock event pins">
              {shockEvents.map((shock) => <button key={shock.timestamp} type="button" onClick={() => void selectHour(shock.timestamp)}
                title={`Inspect ${formatHour(shock.timestamp)} UTC`} aria-label={`Inspect shock ${formatHour(shock.timestamp)} UTC`}
                className="absolute -translate-x-1/2 text-[12px] leading-none text-amber hover:text-white focus-visible:z-10 focus-visible:outline focus-visible:outline-amber"
                style={{ left: `${100 * (shock.timestamp - data.windowStart) / Math.max(1, data.windowEnd - data.windowStart)}%` }}>◆</button>)}
            </div>
          </div>
          <div className="flex flex-wrap gap-4 px-6 pt-3 font-mono text-[9px] uppercase tracking-wider text-muted"><span className="text-[#ee8879]">■ Primary shock / T</span><span className="text-amber">■ Aftershock wave / T+1h</span><span>← → scrub hours · select a pin</span></div>
          <div className="px-5 pb-2 pt-5 font-mono text-[10px] uppercase tracking-wider text-muted sm:px-6">Detected events / select to inspect</div>
          <ShockCards shocks={shockEvents} selected={selectedShock?.timestamp} observations={observations} onSelect={(timestamp) => void selectHour(timestamp)} />
          <div className="mt-5 grid grid-cols-2 divide-x divide-edge border-t border-edge sm:grid-cols-4">
            <Metric label="Worst SOL hour" value={percent(worstSolHour)} note="Hourly log return" accent="text-[#f18a72]" />
            <Metric label="Assets analyzed" value={String(data.assets.length).padStart(2, "0")} note={`of ${22} curated tokens`} />
            <Metric label="Mean SOL beta" value={averageBeta.toFixed(2)} note="OLS, aligned hourly returns" />
            <Metric label="Mean R²" value={averageR2.toFixed(2)} note="OLS fit vs. SOL" accent="text-acid" />
          </div>
          <div className="flex flex-wrap items-center gap-x-5 gap-y-2 border-t border-edge px-5 py-4 sm:px-6">
            <label htmlFor="hour-scrubber" className={`${mono} text-muted`}>Manual hour scrubber</label>
            <input id="hour-scrubber" type="range" min={data.windowStart} max={data.windowEnd} step={3_600_000} value={scrubHour}
              onChange={(event) => setScrubHour(Number(event.target.value))}
              className="min-w-[180px] flex-1 accent-[#d8f36a]" aria-valuetext={formatHour(scrubHour)} />
            <span className="font-mono text-[10px] text-slate-300">{formatHour(scrubHour)} UTC</span>
            <button type="button" disabled={loading} onClick={() => void selectHour(scrubHour)}
              className="border border-edge px-3 py-2 font-mono text-[9px] uppercase tracking-wider text-acid hover:bg-acid/10 disabled:opacity-50">
              {loading ? "Loading…" : "Inspect hour"}
            </button>
          </div>
        </section>

        {selectedShock && <section className="mb-5 border border-edge bg-panel">
          <PanelHeading index="02" detail="Selected event / interactive impact field" title="Blast-radius ShakeMap" />
          <ShakeMap shock={selectedShock} observations={observations} assets={data.assets} matrix={data.residualCorrelations.allHours} />
        </section>}

        <div className="grid gap-5 xl:grid-cols-[minmax(0,1.35fr)_minmax(390px,1fr)]">
          <section className="min-w-0 border border-edge bg-panel">
            <PanelHeading index="03" detail="Same-hour correlations by sector" title="Faultline correlation matrix" />
            <div className="px-5 pb-5 pt-5 sm:px-6">
              <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
                <div>
                  <div className="text-sm text-[#d9e0d9]">Pairwise Pearson correlations</div>
                  <div className="mt-1 text-[11px] text-muted">Grouped by DeFi / Meme / AI · descriptive, not predictive</div>
                </div>
                <div className="flex flex-wrap gap-2">
                  <Toggle value={returnMode} onChange={setReturnMode} options={[{ value: "raw", label: "Raw" }, { value: "residual", label: "SOL-adjusted" }]} />
                  <Toggle value={correlationWindow} onChange={setCorrelationWindow} options={[{ value: "allHours", label: "All hours" }, { value: "drawdownHours", label: "Drawdown hours" }]} />
                </div>
              </div>
              <ClusterHeatmap matrix={matrix} assets={data.assets} />
              <div className="mt-2 flex justify-between font-mono text-[9px] text-muted"><span>−1 / inverse</span><span>0</span><span>+1 / correlated</span></div>
              <div className="mt-5 grid gap-4 border-t border-edge pt-4 sm:grid-cols-2">
                <div>
                  <div className={`${mono} mb-2 text-muted`}>Most correlated pairs</div>
                  {matrix.topPairs.slice(0, 4).map((pair) => <div key={`${pair.first}-${pair.second}`} className="flex justify-between gap-2 py-1 font-mono text-[10px]"><span className="text-slate-300">{pair.first} / {pair.second}</span><span className="text-acid">{pair.correlation.toFixed(2)}</span></div>)}
                </div>
                <div>
                  <div className={`${mono} mb-2 text-muted`}>Most isolated</div>
                  {matrix.isolated.slice(0, 4).map((asset) => <div key={asset.symbol} className="flex justify-between gap-2 py-1 font-mono text-[10px]"><span className="text-slate-300">{asset.symbol}</span><span className="text-[#aebbb0]">{asset.meanAbsoluteCorrelation.toFixed(2)} mean |r|</span></div>)}
                </div>
              </div>
              <p className="mt-4 flex gap-2 text-[10px] leading-5 text-muted"><CircleHelp size={13} className="mt-1 shrink-0" /> Residual return = token log return − OLS beta × SOL log return. Drawdown subset uses the worst 10% of hourly SOL returns.</p>
            </div>
          </section>

          <section className="min-w-0 border border-edge bg-panel">
            <PanelHeading index="04" detail="Descriptive shock analysis" title="Shock breakdown" />
            <div className="border-b border-edge px-5 py-4 sm:px-6">
              <div className={`${mono} text-muted`}>Selected UTC hour</div>
              <div className="mt-1 flex items-center justify-between gap-3 text-sm text-slate-100"><span>{selectedShock ? formatHour(selectedShock.timestamp) : "No event selected"}</span>{selectedShock && <MagnitudeBadge shock={selectedShock} observations={observations} />}</div>
            </div>
            <ShockBreakdown shock={selectedShock} />
          </section>
        </div>

        {selectedShock && <Bulletin shock={selectedShock} observations={observations} source={data.source} refreshedAt={data.refreshedAt} />}

        <section className="mt-5 border border-edge bg-panel">
          <div className="flex flex-wrap items-center justify-between gap-4 border-b border-edge px-5 py-5 sm:px-6">
            <div><div className={`${mono} mb-2 text-muted`}><span className="mr-2 text-acid">05</span> / Beta and model fit</div><h2 className="text-[17px] font-medium tracking-tight text-slate-100">Asset exposure</h2></div>
            <div className={`${mono} flex items-center gap-2 text-muted`}><Waves size={15} className="text-acid" /> {data.assets.length} liquid pools <span className="text-[#52615b]">/</span> &gt;$20k</div>
          </div>
          <div className="grid sm:grid-cols-2 xl:grid-cols-4">
            {data.assets.map((asset) => (
              <article key={asset.symbol} className="border-b border-edge px-5 py-4 last:border-b-0 sm:border-r sm:px-6">
                <div className="flex items-center justify-between"><span className="font-mono text-xs text-slate-100">{asset.symbol}</span><span className="font-mono text-[9px] text-muted">{asset.sector}</span></div>
                <div className="mt-3 grid grid-cols-2 gap-3">
                  <div><div className={`${mono} text-[8px] text-muted`}>SOL beta</div><div className="mt-1 font-mono text-sm text-slate-200">{asset.beta.toFixed(2)}</div></div>
                  <div><div className={`${mono} text-[8px] text-muted`}>R²</div><div className="mt-1 font-mono text-sm text-slate-200">{asset.rSquared.toFixed(2)}</div></div>
                </div>
                <div className="mt-2 font-mono text-[8px] text-muted">{asset.observationCount} aligned hours{asset.liquidityUsd ? ` · $${(asset.liquidityUsd / 1000).toFixed(0)}k pool` : ""}</div>
              </article>
            ))}
          </div>
          {data.excludedTokens.length > 0 && <p className="border-t border-edge px-5 py-3 font-mono text-[9px] text-muted">No qualifying live pool/history: {data.excludedTokens.join(", ")}</p>}
        </section>

        <div className="mt-6 flex flex-wrap items-center justify-between gap-3 text-[11px] text-[#72817a]">
          <div className="flex items-center gap-2"><Activity size={14} className="text-acid" /> Descriptive post-mortem · no predictive lead-lag claims.</div>
        </div>
      </main>
      <footer className="border-t border-edge px-5 py-5 sm:px-9 lg:px-14">
        <div className="mx-auto flex max-w-[1400px] flex-wrap justify-between gap-2 font-mono text-[9px] uppercase tracking-[0.12em] text-[#81908a]"><span>Aftershock / Solana market intelligence</span><span className="flex items-center gap-1.5">Data powered by CoinGecko API <ExternalLink size={11} /></span></div>
      </footer>
    </div>
  );
}
