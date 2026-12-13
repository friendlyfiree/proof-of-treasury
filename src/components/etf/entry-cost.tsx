"use client";

import Link from "next/link";
import { useEffect, useId, useMemo, useRef, useState } from "react";
import { Logo } from "@/components/logo";
import { PRICE_EVENT } from "@/components/terminal/live-total";
import { Kpi } from "@/components/terminal/panel";
import { tabClass } from "@/components/terminal/tabbed-panel";
import * as f from "@/lib/format";
import type { FundLots } from "@/lib/fund-lots";

/** [arrival day, Coingecko price that day, SOL still held, funds] */
export type Lot = [string, number, number, string];
export type EntryCostProps = {
  lots: Lot[];
  avg: number;
  median: number;
  dated: number;
  all: number;
  excluded: { reason: string; sol: number; why: string }[];
  funds: { ticker: string; dated: number; avg_entry: number; href?: string | null; issuer?: string | null; logo?: string | null; flag?: { code: string; file: string } | null }[];
  companies: { id: string; name: string; sol: number; avg_cost: number; ticker?: string | null; href?: string | null; logo?: string | null }[];
  combined: { sol: number; avg_entry: number };
  price: number;
  /** Coingecko's daily SOL price, one value a day from `from` */
  path?: { from: string; usd: number[] } | null;
  /** the funds the ETF page lets a visitor pick for the chart, largest first */
  chips?: { id: string; label: string; logo: string | null }[];
  /** the KPI row and the chart only, for the home page; the tables stay on the ETF page */
  compact?: boolean;
};

// the amber step that passes the chart palette checks on the card surface (dataviz validator, dark mode)
const AMBER = "#d28e05";

// column heads of the three tables, kept in view while the rows scroll
const HEAD = "bg-card xl:sticky xl:top-0 xl:z-[1]";
const TH0 = "h-7 px-2 text-[12px] font-medium uppercase tracking-[0.12em] whitespace-nowrap text-muted-foreground";
const TH = `${TH0} text-right`;
const THL = `${TH0} text-left`;

/** A fund or company: its logo, ticker, issuer or short name, and the flag of where a fund is listed. */
function Holder({ href, logo, ticker, name, flag }: { href?: string | null; logo?: string | null; ticker: string | null; name: string | null; flag?: { code: string; file: string } | null }) {
  const body = (
    <>
      <Logo src={logo} name={name ?? ticker ?? "?"} size={16} />
      {ticker ? <span className="w-[68px] shrink-0 truncate font-semibold text-accent">{ticker}</span> : null}
      {/* on phones a ticker is enough; a fund without one keeps its name */}
      {name ? <span className={`min-w-0 truncate text-muted-foreground group-hover:text-foreground ${ticker ? "hidden sm:inline" : ""}`}>{name}</span> : null}
      {flag ? (
        // eslint-disable-next-line @next/next/no-img-element -- 64 px PNG
        <img data-src={flag.file} alt={`Listed in ${flag.code.toUpperCase()}`} title={`Listed in ${flag.code.toUpperCase()}`} width={14} height={10} className="h-[10px] w-[14px] shrink-0 rounded-[1px] object-cover" />
      ) : null}
    </>
  );
  return href ? (
    <Link href={href} className="group flex min-w-0 items-center gap-2">
      {body}
    </Link>
  ) : (
    <span className="flex min-w-0 items-center gap-2">{body}</span>
  );
}
const H = 260;
const PAD = { l: 8, r: 8, t: 14, b: 22 };
// the strip under the prices where each month's arrivals stand as a bar
const VOL = 30;
const GAP = 8;
const DAY_MS = 86_400_000;

/** The live SOL price: the page's figure until the price feed passes a newer one. */
function useLiveSol(initial: number) {
  const [p, setP] = useState(initial);
  useEffect(() => {
    const on = (ev: Event) => {
      const v = (ev as CustomEvent<Record<string, number | null>>).detail?.solana;
      if (typeof v === "number") setP(v);
    };
    window.addEventListener(PRICE_EVENT, on);
    return () => window.removeEventListener(PRICE_EVENT, on);
  }, []);
  return p;
}

type View = "funds" | "companies" | "months";

const signedUsd = (n: number) => `${n > 0 ? "+" : ""}${f.usd(n)}`;
const tone = (n: number) => (n < 0 ? "text-negative" : "text-positive");

/** Gridline values: about four round steps up to max. */
function yTicks(max: number): number[] {
  const raw = max / 4;
  const p = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 2, 2.5, 5, 10].map((m) => m * p).find((s) => s >= raw)!;
  return Array.from({ length: Math.floor(max / step) }, (_, i) => (i + 1) * step);
}

/** Month starts to label, spaced at least 76 px apart: every 3, 6, 12 or 24 months. */
function xTicks(t0: number, t1: number, width: number): { t: number; label: string }[] {
  const months = (t1 - t0) / (30.44 * DAY_MS);
  const every = [3, 6, 12, 24].find((m) => (width / months) * m >= 76) ?? 24;
  const out: { t: number; label: string }[] = [];
  const start = new Date(t0);
  // k counts months from year 0, so k % every picks Jan, Apr, Jul, Oct for 3 and Januaries of even years for 24
  for (let k = start.getUTCFullYear() * 12 + start.getUTCMonth() + 1; ; k++) {
    const t = Date.UTC(Math.floor(k / 12), k % 12, 1);
    if (t > t1) break;
    if (k % every === 0) out.push({ t, label: every >= 12 ? String(Math.floor(k / 12)) : f.day(new Date(t).toISOString()).replace(/^\d+ /, "") });
  }
  return out;
}

function EntryChart({ lots, avg, live, path, running = false, avgLabel = "ETF average entry" }: { lots: Lot[]; avg: number; live: number; path?: EntryCostProps["path"]; running?: boolean; avgLabel?: string }) {
  const box = useRef<HTMLDivElement>(null);
  // drawn once the box is measured: the page loads no dots, and nothing is ever drawn at the wrong width
  const [w, setW] = useState(0);
  const [hover, setHover] = useState<number | null>(null);

  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const ro = new ResizeObserver(([e]) => setW(Math.round(e.contentRect.width)));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const t0 = Date.parse(lots[0][0]) - 20 * DAY_MS;
  const last = Date.parse(lots[lots.length - 1][0]);
  // room for the last dot, but the axis labels stop at the last arrival: no month that has not happened
  const t1 = last + 30 * DAY_MS;
  // the daily price inside the chart's span, so the line and the dots share one scale
  const p0 = path ? Date.parse(path.from) : 0;
  const line = (path?.usd ?? []).map((v, i) => [p0 + i * DAY_MS, v] as const).filter(([t]) => t >= t0 && t <= t1);
  const ymax = Math.max(...lots.map((l) => l[1]), ...line.map(([, v]) => v), live, avg) * 1.1;
  // prices above, the monthly arrival bars below them, the date axis at the bottom
  const bottom = H - PAD.b - VOL - GAP;
  const xs = (t: number) => PAD.l + ((t - t0) / (t1 - t0)) * (w - PAD.l - PAD.r);
  const ys = (v: number) => PAD.t + (1 - v / ymax) * (bottom - PAD.t);
  const maxSol = Math.max(...lots.map((l) => l[2]));
  const rMax = Math.min(18, Math.max(10, w / 40));
  // dot area follows SOL; the smallest are drawn at 8 px so they stay visible
  const dots = useMemo(
    () =>
      lots
        .map((l, i) => ({ i, cx: xs(Date.parse(l[0])), cy: ys(l[1]), r: Math.max(4, Math.sqrt(l[2] / maxSol) * rMax) }))
        .sort((a, b) => b.r - a.r),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [lots, w, ymax, rMax],
  );
  const order = useMemo(() => lots.map((_, i) => i), [lots]); // by date, for the arrow keys
  // SOL still held, by the month it arrived
  const months = useMemo(() => {
    const m = new Map<string, number>();
    for (const [d, , sol] of lots) m.set(d.slice(0, 7), (m.get(d.slice(0, 7)) ?? 0) + sol);
    return [...m];
  }, [lots]);
  const topMonth = Math.max(...months.map(([, v]) => v));

  const nearest = (x: number, y: number) => {
    let best: number | null = null;
    let bestD = 12; // px beyond a dot's edge that still counts as on it
    for (const d of dots) {
      const dist = Math.hypot(x - d.cx, y - d.cy) - d.r;
      if (dist < bestD) [best, bestD] = [d.i, dist];
    }
    return best;
  };
  const onMove = (e: React.PointerEvent<SVGSVGElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    setHover(nearest(e.clientX - r.left, e.clientY - r.top));
  };
  const onKey = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (e.key !== "ArrowLeft" && e.key !== "ArrowRight" && e.key !== "Escape") return;
    e.preventDefault();
    if (e.key === "Escape") return setHover(null);
    const at = hover === null ? (e.key === "ArrowRight" ? -1 : order.length) : order.indexOf(hover);
    setHover(order[Math.min(order.length - 1, Math.max(0, at + (e.key === "ArrowRight" ? 1 : -1)))]);
  };

  const h = hover === null ? null : lots[hover];
  const hd = hover === null ? null : dots.find((d) => d.i === hover)!;
  const ticks = yTicks(ymax);
  const avgY = ys(avg);
  const liveY = ys(live);
  // the band between what the funds paid and the price now, in the site's gain or loss color
  // it starts at the first arrival: before it the funds had paid nothing
  const bandX = xs(Date.parse(lots[0][0]));
  const band = { x: bandX, y: Math.min(avgY, liveY), h: Math.abs(liveY - avgY), color: live < avg ? "var(--negative)" : "var(--positive)" };
  const pathD = line.map(([t, v], i) => `${i ? "L" : "M"}${xs(t).toFixed(1)} ${ys(v).toFixed(1)}`).join("");
  // the average entry as the SOL arrived, lot by lot: it ends on the average line
  let runD = "";
  if (running) {
    let sol = 0;
    let cost = 0;
    for (const [d, price, n] of lots) {
      sol += n;
      cost += n * price;
      const x = xs(Date.parse(d)).toFixed(1);
      const y = ys(cost / sol).toFixed(1);
      runD += runD ? ` H${x} V${y}` : `M${x} ${y}`;
    }
    if (runD) runD += ` H${(w - PAD.r).toFixed(1)}`;
  }

  return (
    <div
      ref={box}
      className="relative outline-none focus-visible:ring-1 focus-visible:ring-accent"
      style={{ height: H }}
      tabIndex={0}
      role="group"
      aria-label="Entry price by arrival day, one dot per day, dot area by SOL still held. Left and right arrow keys step through the days."
      onKeyDown={onKey}
      onBlur={() => setHover(null)}
    >
      {w > 0 ? (
      <>
      <svg width={w} height={H} viewBox={`0 0 ${w} ${H}`} className="block" aria-hidden="true" onPointerMove={onMove} onPointerLeave={() => setHover(null)}>
        {ticks.map((v) => (
          <line key={v} x1={PAD.l} x2={w - PAD.r} y1={ys(v)} y2={ys(v)} stroke="var(--border)" strokeWidth={1} />
        ))}
        <line x1={PAD.l} x2={w - PAD.r} y1={bottom} y2={bottom} stroke="var(--border)" strokeWidth={1} />
        <line x1={PAD.l} x2={w - PAD.r} y1={H - PAD.b} y2={H - PAD.b} stroke="var(--border-strong)" strokeWidth={1} />
        <rect x={band.x} width={Math.max(0, w - PAD.r - band.x)} y={band.y} height={band.h} fill={band.color} fillOpacity={0.07} />
        {pathD ? <path d={pathD} fill="none" stroke="var(--muted-foreground)" strokeOpacity={0.7} strokeWidth={1} strokeLinejoin="round" /> : null}
        <g fill={AMBER} fillOpacity={0.55}>
          {months.map(([m, sol]) => {
            const a = Math.max(PAD.l, xs(Date.parse(`${m}-01`)));
            const [yy, mm] = m.split("-").map(Number);
            const b = Math.min(w - PAD.r, xs(Date.UTC(yy, mm, 1)));
            const bh = Math.max(1, (sol / topMonth) * VOL);
            return <rect key={m} x={(a + 1).toFixed(1)} width={Math.max(1, b - a - 2).toFixed(1)} y={(H - PAD.b - bh).toFixed(1)} height={bh.toFixed(1)} />;
          })}
        </g>
        <g fill={AMBER} fillOpacity={0.75} stroke="var(--card)" strokeWidth={1.5}>
          {dots.map((d) => (
            <circle key={d.i} cx={d.cx.toFixed(1)} cy={d.cy.toFixed(1)} r={d.r.toFixed(1)} />
          ))}
        </g>
        {runD ? <path d={runD} fill="none" stroke="var(--link)" strokeWidth={1.5} /> : null}
        <line x1={PAD.l} x2={w - PAD.r} y1={avgY} y2={avgY} stroke="var(--muted-foreground)" strokeWidth={1} strokeDasharray="4 3" />
        <line x1={PAD.l} x2={w - PAD.r} y1={liveY} y2={liveY} stroke="var(--foreground)" strokeWidth={1.5} />
        {hd ? <circle cx={hd.cx} cy={hd.cy} r={hd.r + 2} fill="none" stroke="var(--foreground)" strokeWidth={1.5} /> : null}
      </svg>
      <div aria-hidden="true" className="pointer-events-none absolute inset-0 font-mono text-[12px] leading-none">
        {ticks.map((v) => (
          <span key={v} className="absolute -translate-y-[calc(100%+2px)] text-dim" style={{ left: PAD.l + 2, top: ys(v) }}>
            {f.usd(v).replace(/\.00$/, "")}
          </span>
        ))}
        {xTicks(t0, last, w).map((x) => (
          <span key={x.t} className="absolute bottom-0 -translate-x-1/2 text-dim" style={{ left: xs(x.t) }}>
            {x.label}
          </span>
        ))}
        <span className="absolute right-2 bg-card px-1 text-muted-foreground" style={{ top: avgY, transform: `translateY(${avgY < liveY ? "calc(-100% - 3px)" : "3px"})` }}>
          {avgLabel} {f.usd(avg, "detailed")}
        </span>
        <span className="absolute right-2 bg-card px-1 text-foreground" style={{ top: liveY, transform: `translateY(${avgY < liveY ? "3px" : "calc(-100% - 3px)"})` }}>
          SOL now {f.usd(live, "detailed")}
        </span>
        {band.h >= 18 ? (
          <span className={`absolute -translate-y-1/2 bg-card px-1 font-semibold ${tone(live - avg)}`} style={{ left: band.x + 4, top: band.y + band.h / 2 }}>
            {f.pct(live / avg - 1, { signed: true, decimals: 0 })} from the entry
          </span>
        ) : null}
        <span className="absolute bg-card px-1 text-dim" style={{ left: PAD.l, top: H - PAD.b - VOL - 2 }}>
          SOL in, by month
        </span>
      </div>
      </>
      ) : null}
      <div aria-live="polite" className="sr-only">
        {h ? `${f.day(h[0])}: ${f.sol(h[2], "detailed")} SOL arrived at ${f.usd(h[1], "detailed")}, now ${signedUsd(h[2] * (live - h[1]))}` : ""}
      </div>
      {h && hd ? (
        <div
          className="pointer-events-none absolute z-10 w-max max-w-[230px] border border-border-strong bg-panel-head px-2.5 py-2 text-[12px] leading-snug shadow-lg"
          style={
            // above the dot, or below it when there is no room above
            hd.cy - hd.r - 8 >= 76
              ? { left: Math.min(Math.max(hd.cx, 110), w - 110), top: hd.cy - hd.r - 8, transform: "translate(-50%, -100%)" }
              : { left: Math.min(Math.max(hd.cx, 110), w - 110), top: hd.cy + hd.r + 8, transform: "translateX(-50%)" }
          }
        >
          <p className="text-muted-foreground">{f.day(h[0])}</p>
          <p className="mt-0.5 tabular-nums">
            {f.sol(h[2], "detailed")} SOL <span className="text-muted-foreground">{h[3]}</span>
          </p>
          <p className="tabular-nums">
            <span className="text-muted-foreground">entry</span> {f.usd(h[1], "detailed")}
          </p>
          <p className="tabular-nums">
            <span className="text-muted-foreground">now</span> <span className={tone(live - h[1])}>{signedUsd(h[2] * (live - h[1]))}</span>{" "}
            <span className="text-muted-foreground">({f.pct(live / h[1] - 1, { signed: true, decimals: 0 })})</span>
          </p>
        </div>
      ) : null}
    </div>
  );
}

/** Round steps between lo and hi, about four of them. */
function spanTicks(lo: number, hi: number): number[] {
  const raw = (hi - lo) / 4 || 1;
  const p = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 2, 2.5, 5, 10].map((m) => m * p).find((s) => s >= raw)!;
  const out: number[] = [];
  for (let v = Math.ceil(lo / step) * step; v <= hi; v += step) out.push(Math.abs(v) < step / 1e6 ? 0 : v);
  return out;
}

type ResultPoint = { t: number; sol: number; cost: number; value: number; now?: boolean };

/**
 * The paper result over time: each day from the first arrival, the SOL that had arrived by then (of what is still held),
 * worth Coingecko's SOL price that day, less what it cost. The last point is now, at the live price.
 */
function ResultChart({ lots, live, path, who }: { lots: Lot[]; live: number; path?: EntryCostProps["path"]; who: string }) {
  const box = useRef<HTMLDivElement>(null);
  const [w, setW] = useState(0);
  const [hover, setHover] = useState<number | null>(null);
  // clip ids for the gain and loss halves, from React's id without the characters a url() reference trips on
  const id = useId().replace(/[^a-zA-Z0-9_-]/g, "");

  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const ro = new ResizeObserver(([e]) => setW(Math.round(e.contentRect.width)));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const days = useMemo(() => {
    if (!path || !lots.length) return [];
    const got = new Map<string, [number, number]>();
    for (const [d, price, sol] of lots) {
      const g = got.get(d) ?? [0, 0];
      got.set(d, [g[0] + sol, g[1] + sol * price]);
    }
    const p0 = Date.parse(path.from);
    const first = lots[0][0];
    let sol = 0;
    let cost = 0;
    const out: ResultPoint[] = [];
    path.usd.forEach((price, i) => {
      const t = p0 + i * DAY_MS;
      const day = new Date(t).toISOString().slice(0, 10);
      if (day < first) return;
      const g = got.get(day);
      if (g) [sol, cost] = [sol + g[0], cost + g[1]];
      out.push({ t, sol, cost, value: sol * price });
    });
    return out;
  }, [lots, path]);

  if (days.length < 2) return <div ref={box} style={{ height: H }} />;
  const end = days[days.length - 1];
  const pts: ResultPoint[] = [...days, { t: end.t + DAY_MS, sol: end.sol, cost: end.cost, value: end.sol * live, now: true }];
  const res = pts.map((p) => p.value - p.cost);
  const top = Math.max(0, ...res);
  const low = Math.min(0, ...res);
  const pad = (top - low || 1) * 0.08;
  const [lo, hi] = [low - pad, top + pad];
  const t0 = pts[0].t;
  const t1 = pts[pts.length - 1].t;
  const bottom = H - PAD.b;
  const xs = (t: number) => PAD.l + ((t - t0) / (t1 - t0)) * (w - PAD.l - PAD.r);
  const ys = (v: number) => PAD.t + ((hi - v) / (hi - lo)) * (bottom - PAD.t);
  const zero = ys(0);
  const lineD = pts.map((p, i) => `${i ? "L" : "M"}${xs(p.t).toFixed(1)} ${ys(res[i]).toFixed(1)}`).join("");
  const areaD = `${lineD}L${xs(t1).toFixed(1)} ${zero.toFixed(1)}L${xs(t0).toFixed(1)} ${zero.toFixed(1)}Z`;
  const peak = res.indexOf(Math.max(...res));
  const now = res[res.length - 1];

  const at = (x: number) => {
    let best = 0;
    for (let i = 1; i < pts.length; i++) if (Math.abs(xs(pts[i].t) - x) < Math.abs(xs(pts[best].t) - x)) best = i;
    return best;
  };
  const onMove = (e: React.PointerEvent<SVGSVGElement>) => setHover(at(e.clientX - e.currentTarget.getBoundingClientRect().left));
  const onKey = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (e.key !== "ArrowLeft" && e.key !== "ArrowRight" && e.key !== "Escape") return;
    e.preventDefault();
    if (e.key === "Escape") return setHover(null);
    const step = e.key === "ArrowRight" ? 7 : -7;
    setHover((h) => Math.min(pts.length - 1, Math.max(0, (h ?? (step > 0 ? -step : pts.length - 1 - step)) + step)));
  };
  const h = hover === null ? null : pts[hover];
  const hr = hover === null ? 0 : res[hover];
  const when = (p: ResultPoint) => (p.now ? "Now, at the live price" : f.day(new Date(p.t).toISOString()));

  return (
    <div
      ref={box}
      className="relative outline-none focus-visible:ring-1 focus-visible:ring-accent"
      style={{ height: H }}
      tabIndex={0}
      role="group"
      aria-label={`Paper result of the SOL ${who} hold, each day since the first arrival. Left and right arrow keys step a week.`}
      onKeyDown={onKey}
      onBlur={() => setHover(null)}
    >
      {w > 0 ? (
        <>
          <svg width={w} height={H} viewBox={`0 0 ${w} ${H}`} className="block" aria-hidden="true" onPointerMove={onMove} onPointerLeave={() => setHover(null)}>
            <defs>
              <clipPath id={`${id}up`}>
                <rect x={0} y={0} width={w} height={zero} />
              </clipPath>
              <clipPath id={`${id}down`}>
                <rect x={0} y={zero} width={w} height={H - zero} />
              </clipPath>
            </defs>
            {spanTicks(lo, hi).map((v) => (
              <line key={v} x1={PAD.l} x2={w - PAD.r} y1={ys(v)} y2={ys(v)} stroke={v === 0 ? "var(--border-strong)" : "var(--border)"} strokeWidth={1} />
            ))}
            <line x1={PAD.l} x2={w - PAD.r} y1={bottom} y2={bottom} stroke="var(--border-strong)" strokeWidth={1} />
            <path d={areaD} fill="var(--positive)" fillOpacity={0.12} clipPath={`url(#${id}up)`} />
            <path d={areaD} fill="var(--negative)" fillOpacity={0.12} clipPath={`url(#${id}down)`} />
            <path d={lineD} fill="none" stroke="var(--positive)" strokeWidth={1.5} clipPath={`url(#${id}up)`} />
            <path d={lineD} fill="none" stroke="var(--negative)" strokeWidth={1.5} clipPath={`url(#${id}down)`} />
            {res[peak] > 0 ? <circle cx={xs(pts[peak].t)} cy={ys(res[peak])} r={3} fill="var(--positive)" /> : null}
            <circle cx={xs(t1)} cy={ys(now)} r={3} fill={now < 0 ? "var(--negative)" : "var(--positive)"} />
            {h ? <line x1={xs(h.t)} x2={xs(h.t)} y1={PAD.t} y2={bottom} stroke="var(--foreground)" strokeOpacity={0.5} strokeWidth={1} /> : null}
            {h ? <circle cx={xs(h.t)} cy={ys(hr)} r={4} fill="none" stroke="var(--foreground)" strokeWidth={1.5} /> : null}
          </svg>
          <div aria-hidden="true" className="pointer-events-none absolute inset-0 font-mono text-[12px] leading-none">
            {spanTicks(lo, hi).map((v) => (
              <span key={v} className="absolute -translate-y-[calc(100%+2px)] text-dim" style={{ left: PAD.l + 2, top: ys(v) }}>
                {v === 0 ? "$0" : signedUsd(v)}
              </span>
            ))}
            {xTicks(t0, end.t, w).map((x) => (
              <span key={x.t} className="absolute bottom-0 -translate-x-1/2 text-dim" style={{ left: xs(x.t) }}>
                {x.label}
              </span>
            ))}
            {res[peak] > 0 ? (
              <span className="absolute -translate-x-1/2 -translate-y-[calc(100%+6px)] bg-card px-1 whitespace-nowrap text-positive" style={{ left: Math.min(Math.max(xs(pts[peak].t), 70), w - 70), top: ys(res[peak]) }}>
                peak {signedUsd(res[peak])}, {f.day(new Date(pts[peak].t).toISOString()).replace(/^\d+ /, "")}
              </span>
            ) : null}
            <span className={`absolute right-2 bg-card px-1 font-semibold whitespace-nowrap ${tone(now)}`} style={{ top: ys(now), transform: `translateY(${ys(now) > zero ? "calc(-100% - 6px)" : "6px"})` }}>
              now {signedUsd(now)}
            </span>
          </div>
        </>
      ) : null}
      <div aria-live="polite" className="sr-only">
        {h ? `${when(h)}: ${f.sol(h.sol, "detailed")} SOL, at entry ${f.usd(h.cost)}, worth ${f.usd(h.value)}, result ${signedUsd(hr)}` : ""}
      </div>
      {h ? (
        <div
          className="pointer-events-none absolute top-2 z-10 w-max max-w-[230px] border border-border-strong bg-panel-head px-2.5 py-2 text-[12px] leading-snug shadow-lg"
          style={xs(h.t) > w / 2 ? { right: w - xs(h.t) + 10 } : { left: xs(h.t) + 10 }}
        >
          <p className="text-muted-foreground">{when(h)}</p>
          <p className="mt-0.5 tabular-nums">{f.sol(h.sol, "detailed")} SOL</p>
          <p className="tabular-nums">
            <span className="text-muted-foreground">at entry</span> {f.usd(h.cost)} <span className="text-muted-foreground">worth</span> {f.usd(h.value)}
          </p>
          <p className="tabular-nums">
            <span className="text-muted-foreground">result</span> <span className={tone(hr)}>{signedUsd(hr)}</span>{" "}
            <span className="text-muted-foreground">({f.pct(h.cost ? hr / h.cost : null, { signed: true, decimals: 0 })})</span>
          </p>
        </div>
      ) : null}
    </div>
  );
}

const CHART_KINDS = [
  { key: "entry", label: "Entry price" },
  { key: "result", label: "Paper result" },
] as const;

/** The ETF page's chart: entry price or paper result, for all the SOL ETFs or one fund picked from the chips. */
function ChartLab({ p, live }: { p: EntryCostProps; live: number }) {
  const [kind, setKind] = useState<(typeof CHART_KINDS)[number]["key"]>("entry");
  const [scope, setScope] = useState("all");
  const [funds, setFunds] = useState<FundLots[] | null>(null);
  const [failed, setFailed] = useState(false);
  // a fund's own lots load the first time one is picked
  useEffect(() => {
    if (scope === "all" || funds || failed) return;
    let alive = true;
    fetch("/etf-lots.json")
      .then((r) => (r.ok ? (r.json() as Promise<FundLots[]>) : Promise.reject(new Error(String(r.status)))))
      .then((d) => alive && setFunds(d))
      .catch(() => alive && setFailed(true));
    return () => {
      alive = false;
    };
  }, [scope, funds, failed]);

  const chips = p.chips ?? [];
  const chip = chips.find((c) => c.id === scope) ?? null;
  const fund = chip ? (funds?.find((x) => x.id === chip.id) ?? null) : null;
  const lots: Lot[] | null = chip ? (fund ? fund.lots.map(([d, price, sol]): Lot => [d, price, sol, chip.label]) : null) : p.lots;
  const avg = fund ? fund.avg : p.avg;
  const who = chip ? chip.label : "the ETFs";
  const dated = fund ? fund.dated : p.dated;
  const caption =
    kind === "result"
      ? `Each day, the SOL ${chip ? `${chip.label} holds` : "the ETFs hold"} at Coingecko's SOL price that day, less what it cost. The last point moves with the live price.`
      : chip
        ? fund
          ? `${chip.label}: ${f.sol(dated)} SOL with an arrival date, average entry ${f.usd(avg, "detailed")}, ${f.pct(live / avg - 1, { signed: true, decimals: 0 })} at the live price (${signedUsd(dated * (live - avg))}).`
          : ""
        : "Coingecko's daily SOL price. Dots: days SOL arrived, sized by SOL still held. Bars: each month. Blue: the average as SOL came in.";

  const chipClass = (on: boolean) =>
    `flex items-center gap-1 border px-1.5 py-px text-[12px] whitespace-nowrap uppercase transition-colors ${on ? "border-accent bg-accent-soft text-accent" : "border-border text-muted-foreground hover:text-foreground"}`;

  return (
    <>
      <div className="mb-2 flex flex-wrap items-center gap-x-3 gap-y-1.5">
        <div role="group" aria-label="Chart" className="flex shrink-0 gap-1.5">
          {CHART_KINDS.map((k) => (
            <button key={k.key} type="button" aria-pressed={kind === k.key} onClick={() => setKind(k.key)} className={tabClass(kind === k.key)}>
              {k.label}
            </button>
          ))}
        </div>
        <div role="group" aria-label="Funds in the chart" className="flex flex-wrap gap-1 tracking-wider">
          <button type="button" aria-pressed={scope === "all"} onClick={() => setScope("all")} className={chipClass(scope === "all")}>
            All
          </button>
          {chips.map((c) => (
            <button key={c.id} type="button" aria-pressed={scope === c.id} onClick={() => setScope(c.id)} className={chipClass(scope === c.id)}>
              <Logo src={c.logo} name={c.label} size={12} />
              {c.label}
            </button>
          ))}
        </div>
      </div>
      <p className="mb-2 min-h-[18px] font-sans text-[12px] text-muted-foreground">{caption}</p>
      {lots ? (
        kind === "entry" ? (
          <EntryChart key={scope} lots={lots} avg={avg} live={live} path={p.path} running avgLabel={chip ? `${chip.label} average entry` : "ETF average entry"} />
        ) : (
          <ResultChart key={scope} lots={lots} live={live} path={p.path} who={who} />
        )
      ) : (
        <div style={{ height: H }} className="grid place-items-center text-[12px] text-dim">
          {failed ? "The fund's arrivals could not be loaded. Pick All to see every fund." : "Loading the fund's arrivals..."}
        </div>
      )}
    </>
  );
}

/** What the ETFs paid for the SOL they hold, against the live price: KPI row, chart, funds and companies. */
export function EntryCost(p: EntryCostProps) {
  const live = useLiveSol(p.price);
  const paper = p.dated * (live - p.avg);
  const combinedPaper = p.combined.sol * (live - p.combined.avg_entry);
  const under = p.lots.filter((l) => l[1] > live).reduce((s, l) => s + l[2], 0) / p.dated;
  // a share just short of all of it reads 99.99%, never a rounded 100%
  const underText = under >= 0.995 && under < 1 ? `${(Math.floor(under * 10_000) / 100).toFixed(2)}%` : f.pct(under, { decimals: 0 });
  const months = useMemo(() => {
    const m = new Map<string, { sol: number; cost: number }>();
    for (const [d, price, sol] of p.lots) {
      const k = d.slice(0, 7);
      const v = m.get(k) ?? { sol: 0, cost: 0 };
      v.sol += sol;
      v.cost += sol * price;
      m.set(k, v);
    }
    return [...m];
  }, [p.lots]);
  const topMonth = Math.max(...months.map(([, v]) => v.sol));

  // the three tables share one box: a tab picks which, so the panel keeps the height of the monitor next to it
  const [view, setView] = useState<View>("funds");
  const views: { key: View; label: string; about: string }[] = [
    { key: "funds", label: "By fund", about: "SOL with an arrival date, average entry, now against it" },
    { key: "companies", label: "Companies", about: "Coingecko average cost, now against it" },
    { key: "months", label: "By month", about: "SOL still held, its average entry, result at today's price" },
  ];
  const cur = views.find((v) => v.key === view) ?? views[0];

  return (
    <>
      <div className="grid grid-cols-2 gap-px border-b border-border bg-border sm:grid-cols-3 [&>*]:bg-card">
        <Kpi label="ETF average entry" value={<span data-num="etf-avg-entry">{f.usd(p.avg, "detailed")}</span>} note={`median ${f.usd(p.median, "detailed")}, by SOL`} />
        <Kpi label="SOL now" value={f.usd(live, "detailed")} note="Live" />
        <Kpi label="Change" tone={tone(live - p.avg)} value={f.pct(live / p.avg - 1, { signed: true, decimals: 0 })} note="from the average entry" />
        <Kpi label="Paper result" tone={tone(paper)} value={signedUsd(paper)} note={`on ${f.sol(p.dated)} SOL with an arrival date, unrealized`} />
        <Kpi label="Arrived above today's price" value={underText} note="of that SOL, by its arrival price" />
        <Kpi label="With companies" tone={tone(combinedPaper)} value={signedUsd(combinedPaper)} note={`${f.count(p.companies.length, "company", "companies")} at Coingecko average cost added; entry ${f.usd(p.combined.avg_entry, "detailed")}`} />
      </div>
      <div className={`min-w-0 px-3 pt-2 pb-2 ${p.compact ? "" : "border-b border-border"}`}>
        {p.compact || !p.chips?.length ? (
          <>
            <p className="mb-2 font-sans text-[12px] text-muted-foreground">
              Coingecko&apos;s daily SOL price, with a dot for each day SOL arrived (area: SOL still held) and a bar for each month. Hover for a day.
            </p>
            <EntryChart lots={p.lots} avg={p.avg} live={live} path={p.path} />
          </>
        ) : (
          <ChartLab p={p} live={live} />
        )}
      </div>
      {p.compact ? null : (
      <>
      <div className="flex min-h-0 flex-1 flex-col text-[12px]">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 border-b border-border px-3 py-2">
          <div role="tablist" aria-label="Entry prices by" className="flex gap-1.5">
            {views.map((v) => (
              <button
                key={v.key}
                type="button"
                role="tab"
                id={`cost-tab-${v.key}`}
                aria-selected={v.key === cur.key}
                aria-controls="cost-table"
                onClick={() => setView(v.key)}
                className={tabClass(v.key === cur.key)}
              >
                {v.label}
              </button>
            ))}
          </div>
          <p className="ml-auto text-dim">{cur.about}</p>
        </div>
        {/* next to the monitor the table takes the room the monitor leaves and scrolls; stacked, it shows whole. The gutter is
            kept for the scrollbar on every tab, so a long list does not push its columns left */}
        <div className="relative xl:min-h-[168px] xl:flex-1">
          <div role="tabpanel" id="cost-table" aria-labelledby={`cost-tab-${cur.key}`} className="max-xl:overflow-x-auto xl:absolute xl:inset-0 xl:overflow-y-auto xl:[scrollbar-gutter:stable]">
            {view === "funds" ? (
              <table className="w-full">
                <caption className="sr-only">By fund: SOL with an arrival date, the average entry and now against it</caption>
                <thead className={HEAD}>
                  <tr>
                    <th className={`${THL} pl-3`}>Fund</th>
                    <th className={TH}>Dated SOL</th>
                    <th className={TH}>Avg entry</th>
                    <th className={`${TH} pr-3`}>Now</th>
                  </tr>
                </thead>
                <tbody>
                  {p.funds.map((x) => (
                    <tr key={x.ticker || x.issuer || x.href} className="border-t border-border tabular-nums first:border-t-0 hover:bg-muted/60">
                      <td className="py-1 pr-2 pl-3">
                        <Holder href={x.href} logo={x.logo} ticker={x.ticker || null} name={x.issuer ?? null} flag={x.flag ?? null} />
                      </td>
                      <td className="px-2 py-1 text-right">{f.sol(x.dated)}</td>
                      <td className="px-2 py-1 text-right text-muted-foreground">{f.usd(x.avg_entry, "detailed")}</td>
                      <td className={`py-1 pr-3 pl-2 text-right ${tone(live - x.avg_entry)}`}>{f.pct(live / x.avg_entry - 1, { signed: true, decimals: 0 })}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            ) : view === "companies" ? (
              <table className="w-full">
                <caption className="sr-only">Companies: SOL, the Coingecko average cost and now against it</caption>
                <thead className={HEAD}>
                  <tr>
                    <th className={`${THL} pl-3`}>Company</th>
                    <th className={TH}>SOL</th>
                    <th className={TH}>Avg cost</th>
                    <th className={`${TH} pr-3`}>Now</th>
                  </tr>
                </thead>
                <tbody>
                  {p.companies.map((c) => (
                    <tr key={c.id} className="border-t border-border tabular-nums first:border-t-0 hover:bg-muted/60">
                      <td className="max-w-0 py-1 pr-2 pl-3">
                        <Holder href={c.href} logo={c.logo} ticker={c.ticker ?? null} name={f.shortName(c.name)} />
                      </td>
                      <td className="px-2 py-1 text-right">{f.sol(c.sol)}</td>
                      <td className="px-2 py-1 text-right text-muted-foreground">{f.usd(c.avg_cost, "detailed")}</td>
                      <td className={`py-1 pr-3 pl-2 text-right ${tone(live - c.avg_cost)}`}>{f.pct(live / c.avg_cost - 1, { signed: true, decimals: 0 })}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            ) : (
              <table className="w-full">
                <caption className="sr-only">Arrivals by month: SOL still held, its share, the average entry and the result at today&apos;s price</caption>
                <thead className={HEAD}>
                  <tr>
                    <th className={`${THL} pl-3`}>Month</th>
                    <th className={`${THL}`}>SOL still held</th>
                    <th className={TH}>Avg entry</th>
                    <th className={`${TH} pr-3`}>Now</th>
                  </tr>
                </thead>
                <tbody>
                  {months.map(([m, v]) => (
                    <tr key={m} className="border-t border-border tabular-nums first:border-t-0 hover:bg-muted/60">
                      <td className="w-[76px] py-1 pr-2 pl-3 whitespace-nowrap text-muted-foreground sm:w-[92px]">{f.day(`${m}-01`).replace(/^\d+ /, "")}</td>
                      <td className="py-1 pr-2">
                        <span className="flex items-center gap-2">
                          <span aria-hidden className="relative h-2.5 w-14 shrink-0 bg-border sm:w-32">
                            <span className="absolute inset-y-0 left-0" style={{ width: `${Math.max(3, (v.sol / topMonth) * 100)}%`, background: AMBER, opacity: 0.85 }} />
                          </span>
                          <span className="w-16 text-right whitespace-nowrap">{f.sol(v.sol)}</span>
                          <span className="hidden w-10 text-right text-dim sm:inline">{f.pct(v.sol / p.dated, { decimals: 0 })}</span>
                        </span>
                      </td>
                      <td className="px-2 py-1 text-right whitespace-nowrap">{f.usd(v.cost / v.sol, "detailed")}</td>
                      <td className={`py-1 pr-3 pl-2 text-right whitespace-nowrap ${tone(v.sol * live - v.cost)}`}>{signedUsd(v.sol * live - v.cost)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </div>
      </div>
      <p className="border-t border-border px-3 py-2 font-sans text-[12px] leading-relaxed text-dim text-pretty">
        {f.sol(p.dated)} of {f.sol(p.all)} ETF SOL on-chain has an arrival date: SOL that came into a fund&apos;s wallets and stake accounts from outside, after its
        outflows, oldest out first. Moves between a fund&apos;s own accounts are not arrivals. Not dated:{" "}
        {p.excluded.map((e, i) => (
          <span key={e.reason}>
            {i ? "; " : ""}
            {e.reason} {f.sol(e.sol)} ({e.why})
          </span>
        ))}
        . Results are unrealized.
      </p>
      </>
      )}
    </>
  );
}
