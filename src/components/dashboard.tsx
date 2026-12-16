"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import {
  Activity, ChevronDown, CircleHelp, Crosshair, ExternalLink, Waves,
} from "lucide-react";
import {
  Area, CartesianGrid, ComposedChart, ReferenceArea, ReferenceLine, ResponsiveContainer,
  Tooltip, XAxis, YAxis,
} from "recharts";
import type { CorrelationMatrix, ShockWave } from "@/lib/contagion";
import type { SeismographResponse } from "@/lib/seismograph";
import { Bulletin, MagnitudeBadge, MagnitudeMethod, ShakeMap, ShockCards } from "@/components/observatory";
import { magnitudeTier, severityRamp, shockMagnitude } from "@/lib/observatory";

type ReturnMode = "raw" | "residual";
type CorrelationWindow = "allHours" | "drawdownHours";
const mono = "font-mono text-xs uppercase tracking-[0.1em]";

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
        <div className={`${mono} mb-2 text-muted`}><span className="mr-2 text-instrument">{index}</span> / {detail}</div>
        <h2 className="text-[17px] font-medium tracking-tight text-slate-100">{title}</h2>
      </div>
      <Crosshair size={15} className="mt-1 shrink-0 text-[#b0bfc1]" />
    </div>
  );
}

function MobileDisclosure({ summary, children }: { summary: string; children: React.ReactNode }) {
  const [open, setOpen] = useState(true);

  useEffect(() => {
    const desktop = window.matchMedia("(min-width: 481px)");
    const syncOpen = () => setOpen(desktop.matches);
    syncOpen();
    desktop.addEventListener("change", syncOpen);
    return () => desktop.removeEventListener("change", syncOpen);
  }, []);

  return <details open={open} onToggle={(event) => setOpen(event.currentTarget.open)} className="mobile-disclosure">
    <summary className="mobile-disclosure-summary">{summary}</summary>
    {children}
  </details>;
}

function Metric({ label, value, note, accent }: { label: string; value: string; note: string; accent?: string }) {
  return (
    <div className="min-w-0 border-edge px-5 py-4 sm:px-6">
      <div className={`${mono} text-muted`}>{label}</div>
      <div className={`mt-2 font-mono text-xl tracking-tight ${accent ?? "text-slate-100"}`}>{value}</div>
      <div className="mt-1 text-xs text-[#b0bfc1]">{note}</div>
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
          className={`px-2.5 py-1.5 font-mono text-xs uppercase tracking-wider transition ${value === option.value ? "bg-[#303b3e] text-white" : "text-muted hover:text-slate-100"}`}>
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

function ClusterHeatmap({ matrix, assets, shock }: { matrix: CorrelationMatrix; assets: SeismographResponse["assets"]; shock: ShockWave | null }) {
  const [highlight, setHighlight] = useState<{ row: number; col: number } | null>(null);
  const sectorOrder = ["DeFi", "Meme", "AI"];
  const indices = matrix.symbols.map((_, index) => index).sort((a, b) =>
    sectorOrder.indexOf(assets.find((asset) => asset.symbol === matrix.symbols[a])?.sector ?? "")
    - sectorOrder.indexOf(assets.find((asset) => asset.symbol === matrix.symbols[b])?.sector ?? ""));
  const symbols = indices.map((index) => matrix.symbols[index]);
  const hit = new Set(shock?.firstBlast.filter((asset) => asset.worseThanBeta).slice(0, 5).map((asset) => asset.symbol));
  const inspector = highlight ? matrix.values[indices[highlight.row]][indices[highlight.col]] : null;
  const sector = (symbol: string) => assets.find((asset) => asset.symbol === symbol)?.sector;
  return (
    <div>
      <div className="matrix-inspector" aria-live="polite">{highlight ? `${symbols[highlight.row]} / ${symbols[highlight.col]} · r ${inspector?.toFixed(2) ?? "unavailable"}` : "Hover or focus a cell to inspect its correlation."}</div>
      <div className="matrix-scroll" tabIndex={0} aria-label="Correlation matrix, scroll horizontally to view all assets">
        <div className="matrix-grid" style={{ gridTemplateColumns: `90px repeat(${symbols.length}, 26px)`, width: 90 + symbols.length * 26 }}>
          <div />
          {sectorOrder.map((name) => {
            const count = symbols.filter((symbol) => sector(symbol) === name).length;
            return count ? <div key={name} className="matrix-sector" style={{ gridColumn: `span ${count}` }}>{name}</div> : null;
          })}
          <div />
          {symbols.map((symbol) => <div key={symbol} className={`matrix-column ${hit.has(symbol) ? "matrix-hit" : ""}`}>{symbol}</div>)}
          {symbols.map((symbol, row) => <div key={symbol} className="contents">
            <div className={`matrix-row ${hit.has(symbol) ? "matrix-hit" : ""}`}><span>{symbol}</span>{(row === 0 || sector(symbols[row - 1]) !== sector(symbol)) && <small>{sector(symbol)}</small>}</div>
            {indices.map((originalCol, col) => {
              const value = matrix.values[indices[row]][originalCol];
              return <button key={`${symbol}-${symbols[col]}`} type="button" aria-label={`${symbol} and ${symbols[col]}, correlation ${value?.toFixed(2) ?? "unavailable"}`}
                onMouseEnter={() => setHighlight({ row, col })} onFocus={() => setHighlight({ row, col })}
                onMouseLeave={() => setHighlight(null)} onBlur={() => setHighlight(null)}
                style={{ ...correlationStyle(row === col ? null : value), opacity: highlight && highlight.row !== row && highlight.col !== col ? 0.55 : 1 }}
                className={`matrix-cell ${row !== col && value !== null && Math.abs(value) >= 0.5 ? "matrix-strong" : ""} ${col > 0 && sector(symbols[col - 1]) !== sector(symbols[col]) ? "matrix-boundary" : ""}`} />;
            })}
          </div>)}
        </div>
      </div>
      <div className="matrix-gradient" aria-hidden="true" />
      <div className="mt-1 flex justify-between font-mono text-xs text-muted"><span>−1 inverse</span><span>0</span><span>+1 correlated</span></div>
      <p className="mt-2 text-xs text-muted">Outlined cells: |r| ≥ 0.5 · highlighted labels: five worst residual losses at T.</p>
    </div>
  );
}

function AssetMove({ asset }: { asset: ShockWave["firstBlast"][number] }) {
  return (
    <div className="grid grid-cols-[minmax(75px,1fr)_auto_auto] items-center gap-2 border-b border-edge/70 py-2 last:border-0">
      <span className="font-mono text-xs text-slate-200">{asset.symbol}</span>
      <span className={`w-fit border px-1.5 py-0.5 font-mono text-xs uppercase ${asset.sector === "DeFi" ? "border-sky-900/80 text-sky-300" : asset.sector === "Meme" ? "border-amber-900/80 text-amber-300" : "border-violet-900/80 text-violet-300"}`}>{asset.sector}</span>
      <span className={`text-right font-mono text-xs ${asset.worseThanBeta ? "text-[#f18a72]" : "text-[#aebbb0]"}`}>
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
            <h3 className="font-medium text-slate-100">First Blast <span className="font-mono text-instrument">(T)</span></h3>
            <span className="font-mono text-xs text-[#ee8879]">SOL {percent(shock.solMove)}</span>
          </div>
          <p className="mb-3 text-xs text-muted">Raw return <span className="text-muted">/ SOL-adjusted residual</span></p>
          {firstBlastWorst.length ? <div className="max-h-[360px] overflow-y-auto pr-2" tabIndex={0} aria-label="First Blast token returns, scroll to view all tokens">{shock.firstBlast.map((asset) => <AssetMove key={asset.symbol} asset={asset} />)}</div> : <p className="py-3 text-xs text-muted">No shared token observations at this hour.</p>}
          <div className="mt-3 font-mono text-xs uppercase tracking-wider text-muted">{shock.residualBreadth} tokens fell &gt;2% beyond SOL beta</div>
        </div>
        <div className="px-5 py-5 sm:px-6">
          <div className="mb-1 flex items-center justify-between gap-3">
            <h3 className="font-medium text-slate-100">Aftershock Wave <span className="font-mono text-amber">(T+1h)</span></h3>
            <span className="font-mono text-xs text-[#ee8879]">SOL {percent(shock.aftershockWave.solMove)}</span>
          </div>
          <p className="mb-3 text-xs text-muted">Next hourly close · descriptive follow-through only</p>
          {delayedDamage.length ? delayedDamage.map((asset) => <AssetMove key={asset.symbol} asset={asset} />) : <p className="py-3 text-xs text-[#9aa89e]">{shock.aftershockWave.solMove === null ? "Next-hour observations are unavailable." : "No observed tokens showed residual damage greater than 2% in the next hour."}</p>}
          <div className="mt-3 font-mono text-xs uppercase tracking-wider text-muted">{shock.aftershockWave.assets.length} delayed residual losses &gt;2%</div>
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
  const [localRefresh, setLocalRefresh] = useState<string | null>(null);
  const [showMinor, setShowMinor] = useState(false);
  const requestId = useRef(0);
  const mapRef = useRef<HTMLElement>(null);
  const insetScrollRef = useRef<HTMLDivElement>(null);
  const errorRef = useRef<HTMLParagraphElement>(null);

  useEffect(() => {
    setLocalRefresh(formatRefresh(Date.parse(data.refreshedAt), true));
  }, [data.refreshedAt]);

  useEffect(() => {
    const element = insetScrollRef.current;
    if (element) element.scrollLeft = Math.max(0, (element.scrollWidth - element.clientWidth) / 2);
  }, [data.selectedShock?.timestamp]);

  useEffect(() => {
    if (error) errorRef.current?.focus();
  }, [error]);

  async function selectHour(timestamp: number, scrollToMap = false) {
    const id = ++requestId.current;
    setLoading(true);
    setError("");
    try {
      const response = await fetch(`/api/seismograph?hour=${timestamp}`);
      if (!response.ok) throw new Error("Request failed");
      const next: SeismographResponse = await response.json();
      if (id !== requestId.current) return;
      setData(next);
      if (next.selectedShock) setScrubHour(next.selectedShock.timestamp);
      if (scrollToMap && next.selectedShock) mapRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
    } catch {
      if (id === requestId.current) setError("We couldn't load the selected UTC hour. Please try again or choose another hour.");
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
  const visibleShockEvents = showMinor ? shockEvents : shockEvents.filter((shock) => {
    const magnitude = shockMagnitude(shock, observations);
    return magnitude !== null && Math.round(magnitude.value * 10) / 10 >= 3;
  });
  const selectedEventId = String(selectedShock?.timestamp ?? "");
  const insetData = selectedShock ? chartData.filter((point) => Math.abs(point.timestamp - selectedShock.timestamp) <= 6 * 3_600_000) : [];

  return (
    <div className="min-h-screen bg-canvas text-slate-200">
      <header className="border-b border-edge">
        <div className="mx-auto flex h-[68px] max-w-[1512px] items-center justify-between px-5 sm:px-9 lg:px-14">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center border border-edge text-amber"><svg viewBox="0 0 32 32" width="30" height="30" aria-hidden="true"><path d="M2 17h7l3-3 3 8 3-15 3 10h9" fill="none" stroke="currentColor" strokeWidth="1.5" /></svg></div>
            <div>
              <div className="text-[15px] font-bold tracking-[0.12em] text-slate-100">AFTERSHOCK</div>
              <div className="font-mono text-xs uppercase tracking-wide text-muted">Solana long-tail observatory</div>
            </div>
          </div>
          <div className="flex items-center gap-4 sm:gap-8">
            <span className="hidden font-mono text-xs uppercase tracking-wide text-muted sm:block">STN AFT-01 · UTC</span>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-[1512px] px-5 pb-12 pt-9 sm:px-9 lg:px-14 lg:pt-12">
        <div className="mb-8 flex flex-wrap items-end justify-between gap-5">
          <div>
            <div className={`${mono} mb-3 flex items-center gap-2 text-instrument`}><span className="h-1.5 w-1.5 bg-instrument" /> Solana ecosystem / Event analysis</div>
            <h1 className="text-[32px] font-medium leading-tight tracking-[-0.045em] text-[#f0f3ed] sm:text-[42px]">Solana Market Seismograph<span className="text-amber">.</span></h1>
            <p className="mt-3 max-w-xl text-sm leading-6 text-[#b0bfc1]">An observatory for market shocks. Trace the primary impact at T and its aftershock at T+1h.</p>
          </div>
          <div className={`flex max-w-full items-center gap-3 border px-3 py-2.5 ${sourceIsLive ? "border-edge bg-panel" : "border-amber bg-[#30251a]"}`}>
            <span className={`h-2 w-2 shrink-0 rounded-full ${sourceIsLive ? "bg-instrument" : "bg-amber"}`} />
            <div>
              <div className={`font-mono text-xs font-bold tracking-wider ${data.stale ? "text-amber" : sourceIsLive ? "text-instrument" : "text-amber"}`}>{data.stale ? "STALE LIVE OBSERVATORY · LAST GOOD DATA" : sourceIsLive ? "LIVE OBSERVATORY · COINGECKO" : "DEMO OBSERVATORY · NOT MARKET DATA"}</div>
              <div className="mt-1 font-mono text-xs text-muted">Refreshed {formatRefresh(Date.parse(data.refreshedAt))}{localRefresh ? ` · ${localRefresh} local` : ""}</div>
            </div>
          </div>
        </div>

        <div className="mb-5 flex flex-wrap items-center justify-between gap-4 border border-edge bg-[#11161a] px-5 py-4">
          <div className="flex min-w-0 flex-wrap items-center gap-x-6 gap-y-3">
            <div className={`${mono} flex items-center gap-2 text-muted`}><Crosshair size={14} className="text-instrument" /> Detected shock hour</div>
            <div className="hidden h-8 w-px bg-edge sm:block" />
            <div className="relative max-w-full">
              <label htmlFor="event" className="sr-only">Select detected shock hour</label>
              <select id="event" value={selectedEventId} disabled={loading} onChange={(event) => void selectHour(Number(event.target.value))}
                className="max-w-full cursor-pointer appearance-none bg-transparent pr-7 text-sm font-medium text-slate-100 outline-none focus-visible:ring-1 focus-visible:ring-instrument disabled:opacity-50">
                {selectedShock && !shockEvents.some((shock) => shock.timestamp === selectedShock.timestamp) && <option value={selectedShock.timestamp} className="bg-panel">{formatHour(selectedShock.timestamp)} UTC · inspected hour</option>}
                {shockEvents.map((shock) => <option key={shock.timestamp} value={shock.timestamp} className="bg-panel">{formatHour(shock.timestamp)} UTC · SOL {percent(shock.solMove)}</option>)}
              </select>
              <ChevronDown size={15} className="pointer-events-none absolute right-0 top-0.5 text-muted" />
            </div>
          </div>
          <div className={`${mono} flex items-center gap-2 ${sourceIsLive ? "text-instrument" : "text-amber"}`}><span className="h-1.5 w-1.5 rounded-full bg-current" /> {sourceIsLive ? `${data.assets.length} assets · live` : "Illustrative fallback"}</div>
        </div>
        {error && <p ref={errorRef} tabIndex={-1} role="alert" className="mb-5 border border-red-900 bg-red-950/30 px-4 py-3 text-sm text-red-300">{error}</p>}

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
                <XAxis dataKey="timestamp" type="number" domain={[data.windowStart, data.windowEnd]} tickFormatter={(value: number) => new Date(value).toLocaleDateString(undefined, { month: "short", day: "numeric", timeZone: "UTC" })}
                  tick={{ fill: "#b0bfc1", fontSize: 11, fontFamily: "var(--font-mono)" }} axisLine={false} tickLine={false} minTickGap={45} dy={10} />
                <YAxis width={55} tickFormatter={(value: number) => `${value.toFixed(0)}%`} tick={{ fill: "#b0bfc1", fontSize: 11, fontFamily: "var(--font-mono)" }} axisLine={false} tickLine={false} />
                <Tooltip cursor={{ stroke: "#d8c49b", strokeWidth: 1, strokeDasharray: "2 4" }} labelFormatter={(value) => `${formatHour(Number(value))} UTC`} formatter={(value, name) => [`${Number(value).toFixed(2)}%`, name]}
                  contentStyle={{ background: "#111a1b", border: "1px solid #35433e", fontSize: 11, fontFamily: "monospace" }} labelStyle={{ color: "#b2beb4" }} />
                {selectedShock && <ReferenceArea x1={selectedShock.timestamp} x2={selectedShock.timestamp + 3_600_000} fill="#e36b5f" fillOpacity={0.23} />}
                {selectedShock && <ReferenceArea x1={selectedShock.timestamp + 3_600_000} x2={selectedShock.timestamp + 7_200_000} fill="#efb867" fillOpacity={0.19} />}
                {selectedShock && <ReferenceLine x={selectedShock.timestamp} stroke="#e1bd79" strokeDasharray="3 4" />}
                <Area type="monotone" dataKey="assets" name={returnMode === "raw" ? "Mean raw token return" : "Mean SOL-adjusted return"}
                  stroke="#e1bd79" strokeWidth={1} fill="none" connectNulls={false} dot={false} animationDuration={350} />
                <Area type="linear" dataKey="sol" name="SOL return" stroke="#f08078" strokeWidth={1} fill="none" connectNulls={false} dot={false} isAnimationActive={false} />
              </ComposedChart>
            </ResponsiveContainer>
            <div className="absolute left-[43px] right-6 top-0 h-6" aria-label="Shock event pins">
              {visibleShockEvents.map((shock) => {
                const magnitude = shockMagnitude(shock, observations);
                const tier = magnitudeTier(magnitude?.value ?? null);
                return <button key={shock.timestamp} type="button" onClick={() => void selectHour(shock.timestamp)}
                  title={`Inspect ${formatHour(shock.timestamp)} UTC`} aria-label={`Inspect shock ${formatHour(shock.timestamp)} UTC, ${magnitude ? `magnitude ${magnitude.value.toFixed(1)}, ${tier?.toLowerCase()}` : "magnitude unavailable"}`}
                  className="event-pin" style={{ left: `${100 * (shock.timestamp - data.windowStart) / Math.max(1, data.windowEnd - data.windowStart)}%`, color: tier ? severityRamp[tier] : "#b0bfc1" }}>
                  <span style={{ width: `${6 + (magnitude?.value ?? 1)}px`, height: `${6 + (magnitude?.value ?? 1)}px` }} />
                </button>;
              })}
            </div>
          </div>
          <div className="flex flex-wrap gap-4 px-6 pt-3 font-mono text-xs uppercase tracking-wider text-muted"><span className="text-[#ee8879]">■ Primary shock / T</span><span className="text-amber">■ Aftershock wave / T+1h</span><span>← → scrub hours · select a pin</span></div>
          {selectedShock && <div className="px-5 pt-5 sm:px-6">
            <h3 className="font-mono text-xs uppercase text-slate-200">Event-window seismogram / ±6 hours</h3>
            <p className="mt-1 text-xs text-muted">Hourly UTC · scroll chart horizontally on narrow screens</p>
            <div ref={insetScrollRef} className="inset-scroll mt-3" tabIndex={0} role="region" aria-label="Event-window seismogram, centered on T. Scroll horizontally to inspect six hours before and after the event."><div className="h-[240px] min-w-[720px]">
              <ResponsiveContainer width="100%" height="100%"><ComposedChart data={insetData} margin={{ top: 24, right: 20, left: 0, bottom: 0 }}>
                <CartesianGrid stroke="#344044" />
                <XAxis dataKey="timestamp" type="number" domain={[selectedShock.timestamp - 6 * 3_600_000, selectedShock.timestamp + 6 * 3_600_000]} ticks={Array.from({ length: 13 }, (_, i) => selectedShock.timestamp + (i - 6) * 3_600_000)} tickFormatter={(value: number) => `${new Date(value).getUTCHours().toString().padStart(2, "0")}:00`} tick={{ fill: "#b0bfc1", fontSize: 11 }} />
                <YAxis width={55} tickFormatter={(value: number) => `${value}%`} tick={{ fill: "#b0bfc1", fontSize: 11 }} />
                <Tooltip labelFormatter={(value) => `${formatHour(Number(value))} UTC`} formatter={(value, name) => [`${Number(value).toFixed(2)}%`, name]} contentStyle={{ background: "#11161a", border: "1px solid #59676a", fontSize: 12 }} />
                <ReferenceArea x1={selectedShock.timestamp - 1_800_000} x2={selectedShock.timestamp + 1_800_000} fill="#f08078" fillOpacity={0.25} />
                <ReferenceArea x1={selectedShock.timestamp + 1_800_000} x2={selectedShock.timestamp + 5_400_000} fill="#e1bd79" fillOpacity={0.25} />
                <ReferenceLine x={selectedShock.timestamp} stroke="#f08078" label={{ value: "T", position: "top", fill: "#f4aaa2", fontSize: 12 }} />
                <ReferenceLine x={selectedShock.timestamp + 3_600_000} stroke="#e1bd79" label={{ value: "T+1h", position: "top", fill: "#e1bd79", fontSize: 12 }} />
                <Area type="linear" dataKey="assets" name={returnMode === "raw" ? "Mean raw token return" : "Mean SOL-adjusted return"} stroke="#e1bd79" strokeWidth={1} fill="none" dot={false} animationDuration={350} />
                <Area type="linear" dataKey="sol" name="SOL return" stroke="#f08078" strokeWidth={1} fill="none" dot={false} isAnimationActive={false} />
              </ComposedChart></ResponsiveContainer>
            </div></div>
            <div className="mt-2 flex flex-wrap gap-4 font-mono text-xs"><span className="text-[#f4aaa2]">■ FIRST BLAST · T</span><span className="text-amber">■ AFTERSHOCK WAVE · T+1h</span></div>
          </div>}
          <div className="px-5 pt-5 sm:px-6"><MagnitudeMethod shock={selectedShock} observations={observations} /></div>
          <div className="pt-5"><ShockCards shocks={shockEvents} selected={selectedShock?.timestamp} observations={observations} showMinor={showMinor} onToggleMinor={() => setShowMinor((value) => !value)} onSelect={(timestamp) => void selectHour(timestamp, true)} /></div>
          <div className="mt-5 grid grid-cols-2 divide-x divide-edge border-t border-edge sm:grid-cols-4">
            <Metric label="Worst SOL hour" value={percent(worstSolHour)} note="Hourly log return" accent="text-[#f18a72]" />
            <Metric label="Assets analyzed" value={String(data.assets.length).padStart(2, "0")} note={`of ${22} curated tokens`} />
            <Metric label="Mean SOL beta" value={averageBeta.toFixed(2)} note="OLS, aligned hourly returns" />
            <Metric label="Mean R²" value={averageR2.toFixed(2)} note="OLS fit vs. SOL" accent="text-instrument" />
          </div>
          <div className="flex flex-wrap items-center gap-x-5 gap-y-2 border-t border-edge px-5 py-4 sm:px-6">
            <label htmlFor="hour-scrubber" className={`${mono} text-muted`}>Manual hour scrubber</label>
            <input id="hour-scrubber" type="range" min={data.windowStart} max={data.windowEnd} step={3_600_000} value={scrubHour}
              onChange={(event) => setScrubHour(Number(event.target.value))}
              className="min-w-[180px] flex-1 accent-[#e1bd79]" aria-valuetext={formatHour(scrubHour)} />
            <span className="font-mono text-xs text-slate-300">{formatHour(scrubHour)} UTC</span>
            <button type="button" disabled={loading} onClick={() => void selectHour(scrubHour)}
              className="border border-edge px-3 py-2 font-mono text-xs uppercase tracking-wider text-instrument hover:bg-instrument/10 disabled:opacity-50">
              {loading ? "Loading…" : "Inspect hour"}
            </button>
          </div>
        </section>

        <div id="selected-event" tabIndex={-1} className="event-status" role="status" aria-live="polite">{loading ? "Loading selected event…" : selectedShock ? `Selected event · ${formatHour(selectedShock.timestamp)} UTC · SOL ${percent(selectedShock.solMove)}` : "No event selected"}</div>
        {selectedShock && <section ref={mapRef} className="mb-5 scroll-mt-20 border border-edge bg-panel">
          <PanelHeading index="02" detail="Selected event / interactive impact field" title="Blast-radius ShakeMap" />
          <ShakeMap shock={selectedShock} observations={observations} assets={data.assets} matrix={data.residualCorrelations.allHours} />
        </section>}

        <div className="grid gap-5 xl:grid-cols-[minmax(0,1.35fr)_minmax(390px,1fr)]">
          <section className="min-w-0 border border-edge bg-panel">
            <PanelHeading index="03" detail="Same-hour correlations by sector" title="Faultline correlation matrix" />
            <MobileDisclosure summary="Show correlation matrix and network summary">
              <div className="px-5 pb-5 pt-5 sm:px-6">
                <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <div className="text-sm text-[#d9e0d9]">Pairwise Pearson correlations</div>
                    <div className="mt-1 text-xs text-muted">Grouped by DeFi / Meme / AI · descriptive, not predictive</div>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <Toggle value={returnMode} onChange={setReturnMode} options={[{ value: "raw", label: "Raw" }, { value: "residual", label: "SOL-adjusted" }]} />
                    <Toggle value={correlationWindow} onChange={setCorrelationWindow} options={[{ value: "allHours", label: "All hours" }, { value: "drawdownHours", label: "Drawdown hours" }]} />
                  </div>
                </div>
                <ClusterHeatmap matrix={matrix} assets={data.assets} shock={selectedShock} />
                <div className="mt-5 grid gap-4 border-t border-edge pt-4 sm:grid-cols-2">
                  <div>
                    <div className={`${mono} mb-2 text-muted`}>Most correlated pairs</div>
                    {matrix.topPairs.slice(0, 4).map((pair) => <div key={`${pair.first}-${pair.second}`} className="flex justify-between gap-2 py-1 font-mono text-xs"><span className="text-slate-300">{pair.first} / {pair.second}</span><span className="text-instrument">{pair.correlation.toFixed(2)}</span></div>)}
                  </div>
                  <div>
                    <div className={`${mono} mb-2 text-muted`}>Most isolated</div>
                    {matrix.isolated.slice(0, 4).map((asset) => <div key={asset.symbol} className="flex justify-between gap-2 py-1 font-mono text-xs"><span className="text-slate-300">{asset.symbol}</span><span className="text-[#aebbb0]">{asset.meanAbsoluteCorrelation.toFixed(2)} mean |r|</span></div>)}
                  </div>
                </div>
                <p className="mt-4 flex gap-2 text-xs leading-5 text-muted"><CircleHelp size={13} className="mt-1 shrink-0" /> Residual return = token log return − OLS beta × SOL log return. Drawdown subset uses the worst 10% of hourly SOL returns.</p>
              </div>
            </MobileDisclosure>
          </section>

          <section className="min-w-0 border border-edge bg-panel">
            <PanelHeading index="04" detail="Descriptive shock analysis" title="Shock breakdown" />
            <MobileDisclosure summary="Show first blast and aftershock details">
              <div className="border-b border-edge px-5 py-4 sm:px-6">
                <div className={`${mono} text-muted`}>Selected UTC hour</div>
                <div className="mt-1 flex items-center justify-between gap-3 text-sm text-slate-100"><span>{selectedShock ? formatHour(selectedShock.timestamp) : "No event selected"}</span>{selectedShock && <MagnitudeBadge shock={selectedShock} observations={observations} />}</div>
              </div>
              <ShockBreakdown shock={selectedShock} />
            </MobileDisclosure>
          </section>
        </div>

        {selectedShock && <Bulletin shock={selectedShock} observations={observations} source={data.source} refreshedAt={data.refreshedAt} stale={data.stale} />}

        <section className="mt-5 border border-edge bg-panel">
          <div className="flex flex-wrap items-center justify-between gap-4 border-b border-edge px-5 py-5 sm:px-6">
            <div><div className={`${mono} mb-2 text-muted`}><span className="mr-2 text-instrument">05</span> / Beta and model fit</div><h2 className="text-[17px] font-medium tracking-tight text-slate-100">Asset exposure</h2></div>
            <div className={`${mono} flex items-center gap-2 text-muted`}><Waves size={15} className="text-instrument" /> {data.assets.length} liquid pools <span className="text-[#b0bfc1]">/</span> &gt;$20k</div>
          </div>
          <MobileDisclosure summary="Show token exposure and model fit">
            <div className="grid sm:grid-cols-2 xl:grid-cols-4">
              {data.assets.map((asset) => (
                <article key={asset.symbol} className="border-b border-edge px-5 py-4 last:border-b-0 sm:border-r sm:px-6">
                  <div className="flex items-center justify-between"><span className="font-mono text-xs text-slate-100">{asset.symbol}</span><span className="font-mono text-xs text-muted">{asset.sector}</span></div>
                  <div className="mt-3 grid grid-cols-2 gap-3">
                    <div><div className={`${mono} text-xs text-muted`}>SOL beta</div><div className="mt-1 font-mono text-sm text-slate-200">{asset.beta.toFixed(2)}</div></div>
                    <div><div className={`${mono} text-xs text-muted`}>R²</div><div className="mt-1 font-mono text-sm text-slate-200">{asset.rSquared.toFixed(2)}</div></div>
                  </div>
                  <div className="mt-2 font-mono text-xs text-muted">{asset.observationCount} aligned hours{asset.liquidityUsd ? ` · $${(asset.liquidityUsd / 1000).toFixed(0)}k pool` : ""}</div>
                </article>
              ))}
            </div>
            {data.excludedTokens.length > 0 && <p className="border-t border-edge px-5 py-3 font-mono text-xs text-muted">No qualifying live pool/history: {data.excludedTokens.join(", ")}</p>}
          </MobileDisclosure>
        </section>

        <div className="mt-6 flex flex-wrap items-center justify-between gap-3 text-xs text-[#b0bfc1]">
          <div className="flex items-center gap-2"><Activity size={14} className="text-instrument" /> Descriptive post-mortem · no predictive lead-lag claims.</div>
        </div>
      </main>
      <footer className="border-t border-edge px-5 py-5 sm:px-9 lg:px-14">
        <div className="mx-auto flex max-w-[1400px] flex-wrap justify-between gap-2 font-mono text-xs uppercase tracking-[0.12em] text-[#b0bfc1]"><span>Aftershock / Solana market intelligence</span><a className="flex items-center gap-1.5 underline underline-offset-4" href="https://www.coingecko.com/en/api" target="_blank" rel="noopener noreferrer">Data powered by CoinGecko API <ExternalLink size={14} /></a></div>
      </footer>
    </div>
  );
}
