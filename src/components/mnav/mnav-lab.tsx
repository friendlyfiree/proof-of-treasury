"use client";

import Link from "next/link";
import { startTransition, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Logo } from "@/components/logo";
import { Panel } from "@/components/terminal/panel";
import type { CoinHead, MnavCompany, MnavData } from "@/lib/data";
import * as f from "@/lib/format";
import { COINS, OTHERS, type Prices, type Result, type Scenario, coinLabel, riskLevel, simulate, stressCurve } from "@/lib/mnav";
import { RISK_NOTE, Risk } from "@/components/ui";
import type { ChainCheck } from "@/lib/receipt";
import { dataSource, OTHER_CHAINS, SOL_ONCHAIN } from "@/lib/sources";
import { PurchaseHistory } from "./purchase-history";

type SortKey = "nav" | "risk" | "pnlPct" | "mnav" | "breakEven" | "mnavOne" | "name";
type Row = { c: MnavCompany; r: Result; price: number | null };

/** above this the company's crypto is a small part of its value and the exact multiple only distracts */
const HIGH_MNAV = 10;
const PRESETS = [
  { label: "CRASH", v: -50 },
  { label: "BEAR", v: -25 },
  { label: "NOW", v: 0 },
  { label: "BULL", v: 50 },
  { label: "2X", v: 100 },
];

const th = "h-7 px-2.5 text-left text-[12px] font-medium uppercase tracking-[0.12em] text-muted-foreground whitespace-nowrap select-none";
const td = "px-2.5 py-1.5 whitespace-nowrap";
const tdNum = `${td} text-right tabular-nums`;
const chip = "h-6 border px-2 text-[12px] font-semibold tracking-wider transition-colors";

const dist = (target: number | null, price: number | null) => (target !== null && price ? target / price - 1 : null);
const tone = (x: number | null, flip = false) => (x === null || x === 0 ? "" : (x > 0) !== flip ? "text-positive" : "text-negative");
const mnavTone = (m: number | null) => (m === null ? "text-dim" : m < 1 ? "text-negative" : m < 1.5 ? "text-partial" : "text-foreground");

const SLIDERS: string[] = [...COINS, OTHERS];
// the table opens on the SOL companies; a link to one company (?sel=) opens on that company's coin
const FIRST_COIN = "solana";

function readUrl(): { shocks: Record<string, number>; beta: number; coin: string | null; sel: string | null } {
  const q = new URLSearchParams(window.location.search);
  const shocks: Record<string, number> = {};
  for (const c of SLIDERS) {
    const v = Number(q.get(coinLabel(c).toLowerCase()));
    if (Number.isFinite(v) && v !== 0) shocks[c] = Math.max(-90, Math.min(300, v));
  }
  const raw = q.get("beta");
  const beta = raw === null ? 1 : Number(raw); // default: the share price follows its main coin
  return { shocks, beta: Number.isFinite(beta) ? Math.max(0, Math.min(2, beta)) : 1, coin: q.get("coin"), sel: q.get("sel") };
}

function Curve({ c, base, live, s }: { c: MnavCompany; base: Prices; live: Prices; s: Scenario }) {
  const pts = useMemo(() => stressCurve(c, base, live, s), [c, base, live, s]);
  const r = simulate(c, base, live, s);
  const W = 320;
  const H = 150;
  const pad = { l: 30, r: 8, t: 10, b: 20 };
  // labels are HTML over the SVG, placed in percent, so they stay 12 px however wide the chart is drawn
  const px = (v: number) => `${(v / W) * 100}%`;
  const py = (v: number) => `${(v / H) * 100}%`;
  const xs = (x: number) => pad.l + ((x + 80) / 280) * (W - pad.l - pad.r);
  if (!pts.some((p) => p.risk !== null)) {
    return <p className="px-3 py-4 font-sans text-[12px] text-muted-foreground">Coingecko has neither cost nor mNAV for this company, so there is no risk score.</p>;
  }
  const ys = (y: number) => pad.t + (1 - y / 100) * (H - pad.t - pad.b);
  const path = pts.filter((p) => p.risk !== null).map((p, i) => `${i ? "L" : "M"}${xs(p.shock).toFixed(1)},${ys(p.risk!).toFixed(1)}`).join(" ");
  const price = live[r.main] ?? null;
  const marks = [
    { x: s.shocks[r.main] ?? 0, label: "SCENARIO", cls: "stroke-accent", text: "fill-accent" },
    { x: (dist(r.breakEven, price) ?? NaN) * 100, label: "COST", cls: "stroke-positive", text: "fill-positive" },
    { x: (dist(r.mnavOneAt, price) ?? NaN) * 100, label: "mNAV 1", cls: "stroke-negative", text: "fill-negative" },
  ].filter((m) => Number.isFinite(m.x) && m.x >= -80 && m.x <= 200);
  return (
    <div className="relative mx-auto w-full max-w-[560px] pb-4">
    <svg viewBox={`0 0 ${W} ${H}`} className="w-full" role="img" aria-label={`Risk score of ${c.name} as ${coinLabel(r.main)} moves`}>
      <rect x={pad.l} y={ys(100)} width={W - pad.l - pad.r} height={ys(67) - ys(100)} className="fill-negative/10" />
      {[0, 34, 67, 100].map((v) => (
        <g key={v}>
          <line x1={pad.l} x2={W - pad.r} y1={ys(v)} y2={ys(v)} className={v === 67 ? "stroke-negative/60" : "stroke-border"} strokeDasharray={v === 67 ? "3 3" : undefined} />
        </g>
      ))}
      <path d={path} fill="none" className="stroke-foreground" strokeWidth={1.5} />
      {r.risk !== null && Number.isFinite(marks[0]?.x) && <circle cx={xs(s.shocks[r.main] ?? 0)} cy={ys(r.risk)} r={3} className="fill-accent" />}
      {marks.map((m, i) => (
        <g key={m.label}>
          <line x1={xs(m.x)} x2={xs(m.x)} y1={pad.t} y2={H - pad.b} className={m.cls} strokeDasharray={m.label === "SCENARIO" ? undefined : "2 3"} />
        </g>
      ))}
    </svg>
    <div aria-hidden="true">
      {[0, 34, 67, 100].map((v) => (
        <span key={v} className="pointer-events-none absolute font-mono text-[12px] leading-none -translate-x-full -translate-y-1/2 pr-1 text-muted-foreground" style={{ left: px(pad.l), top: py(ys(v)) }}>
          {v}
        </span>
      ))}
      <span className="pointer-events-none absolute font-mono text-[12px] leading-none -translate-y-[calc(100%+2px)] text-negative" style={{ right: px(pad.r + 2), top: py(ys(67)) }}>
        HIGH RISK
      </span>
      {[-80, -40, 0, 50, 100, 200].map((x) => (
        <span key={x} className="pointer-events-none absolute font-mono text-[12px] leading-none bottom-0 -translate-x-1/2 text-muted-foreground" style={{ left: px(xs(x)) }}>
          {x > 0 ? `+${x}` : x}%
        </span>
      ))}
      {marks.map((m, i) => (
        <span key={m.label} className={`pointer-events-none absolute font-mono text-[12px] leading-none pl-1 ${m.text.replace("fill-", "text-")}`} style={{ left: px(xs(m.x)), top: `calc(${py(pad.t)} + ${i * 14}px)` }}>
          {m.label}
        </span>
      ))}
    </div>
    </div>
  );
}

const FIRST_ROWS = 25; // the table scrolls; the rest render on "Show all" or with a search

/** The 7-day price line of the chosen coin, from Coingecko /coins/markets. */
function Spark({ p, up }: { p: number[]; up: boolean }) {
  const lo = Math.min(...p);
  const hi = Math.max(...p);
  const pts = p.map((v, i) => `${((i / (p.length - 1)) * 120).toFixed(1)},${(22 - ((v - lo) / (hi - lo || 1)) * 20).toFixed(1)}`).join(" ");
  return (
    <svg viewBox="0 0 120 24" width="120" height="24" aria-hidden="true" className="shrink-0">
      <polyline points={pts} fill="none" strokeWidth="1.25" className={up ? "stroke-positive" : "stroke-negative"} />
    </svg>
  );
}

/** Logo, live price, 24h and 7d change and the 7-day line of the coin the lab shows. */
function CoinHeader({ h, price, change }: { h: CoinHead; price: number | null; change: number | null }) {
  const c24 = change ?? h.change_24h;
  return (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 border-b border-border px-3 py-1.5 text-[12px]" data-source="cg-coins-markets cg-simple-price">
      <span className="flex items-center gap-1.5 font-semibold tracking-wider">
        <Logo src={h.logo} name={h.symbol} size={14} />
        {h.symbol}
      </span>
      <span className="tabular-nums">{f.usd(price ?? h.price, "detailed")}</span>
      <span className="text-muted-foreground">
        24h <span className={`tabular-nums ${tone(c24)}`}>{f.pct(c24 === null ? null : c24 / 100, { signed: true })}</span>
      </span>
      <span className="text-muted-foreground">
        7d <span className={`tabular-nums ${tone(h.change_7d)}`}>{f.pct(h.change_7d === null ? null : h.change_7d / 100, { signed: true })}</span>
      </span>
      <Spark p={h.spark} up={(h.spark.at(-1) ?? 0) >= (h.spark[0] ?? 0)} />
      <span className="text-dim">7 days</span>
    </div>
  );
}

export function MnavLab({ data, heads = {}, checks = {} }: { data: MnavData; heads?: Record<string, CoinHead>; checks?: Record<string, ChainCheck[]> }) {
  const base: Prices = useMemo(() => Object.fromEntries(Object.entries(data.prices).map(([k, v]) => [k, v.usd])), [data.prices]);
  const [live, setLive] = useState<Prices>(base);
  const [change, setChange] = useState<Record<string, number | null>>(() => Object.fromEntries(Object.entries(data.prices).map(([k, v]) => [k, v.change_24h])));
  const [liveAt, setLiveAt] = useState<string | null>(null);
  const [shocks, setShocks] = useState<Record<string, number>>({});
  const [beta, setBeta] = useState(1);
  const [coin, setCoin] = useState(FIRST_COIN);
  const [query, setQuery] = useState("");
  const [sort, setSort] = useState<{ key: SortKey; desc: boolean }>({ key: "nav", desc: true });
  const [sel, setSel] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const ready = useRef(false); // a ref, not state: reading the link must not draw the table a second time
  const [full, setFull] = useState(false);

  // scenario from the URL, so a shared link opens the same view
  useEffect(() => {
    const u = readUrl();
    if (Object.keys(u.shocks).length) setShocks(u.shocks); // an empty scenario keeps the first render, so the table is not worked out twice
    setBeta(u.beta);
    const picked = u.sel ? data.companies.find((c) => c.id === u.sel) : undefined;
    const main = picked ? simulate(picked, base, base, { shocks: {}, beta: 1 }).main : null;
    setCoin(u.coin ?? (main ? ((COINS as readonly string[]).includes(main) ? main : OTHERS) : FIRST_COIN));
    setSel(u.sel);
  }, []);

  // live prices, refreshed every minute
  useEffect(() => {
    let alive = true;
    const load = () =>
      fetch("/api/prices")
        .then((r) => (r.ok ? r.json() : null))
        .then((d: { at: string; stored?: boolean; prices: Record<string, { usd: number | null; change_24h: number | null }> } | null) => {
          // stored prices are the ones the Lab started with (a copy without a key)
          if (!alive || !d || d.stored) return;
          // a transition: re-pricing every company yields to the browser instead of holding it in one long task
          startTransition(() => {
            setLive((p) => ({ ...p, ...Object.fromEntries(Object.entries(d.prices).filter(([, v]) => v.usd).map(([k, v]) => [k, v.usd])) }));
            setChange((p) => ({ ...p, ...Object.fromEntries(Object.entries(d.prices).map(([k, v]) => [k, v.change_24h])) }));
            setLiveAt(d.at);
          });
        })
        .catch(() => {});
    // the first refresh waits for the page to finish loading
    let t: ReturnType<typeof setInterval> | undefined;
    let first: ReturnType<typeof setTimeout> | undefined;
    const begin = () => {
      first = setTimeout(() => {
        load();
        t = setInterval(load, 60_000);
      }, 1000);
    };
    if (document.readyState === "complete") begin();
    else window.addEventListener("load", begin, { once: true });
    return () => {
      alive = false;
      clearTimeout(first);
      clearInterval(t);
      window.removeEventListener("load", begin);
    };
  }, []);

  const scenario: Scenario = useMemo(() => ({ shocks, beta }), [shocks, beta]);

  useEffect(() => {
    // the first run comes before the shared link has been read: do not overwrite it
    if (!ready.current) {
      ready.current = true;
      return;
    }
    const q = new URLSearchParams();
    for (const c of SLIDERS) if (shocks[c]) q.set(coinLabel(c).toLowerCase(), String(shocks[c]));
    if (beta !== 1) q.set("beta", String(beta));
    if (coin !== FIRST_COIN) q.set("coin", coin);
    if (sel) q.set("sel", sel);
    const s = q.toString();
    window.history.replaceState(null, "", s ? `?${s}` : window.location.pathname);
  }, [shocks, beta, coin, sel]);

  const all: Row[] = useMemo(
    () => data.companies.map((c) => ({ c, r: simulate(c, base, live, scenario), price: null as number | null })).map((x) => ({ ...x, price: live[x.r.main] ?? null })),
    [data.companies, base, live, scenario],
  );

  const rows = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = all.filter((x) => (coin === "all" || x.r.main === coin || (coin === OTHERS && !(COINS as readonly string[]).includes(x.r.main))) && (!q || x.c.name.toLowerCase().includes(q) || x.c.symbol.toLowerCase().includes(q)));
    const key = (x: Row): number | string | null => {
      switch (sort.key) {
        case "name":
          return x.c.name;
        case "nav":
          return x.r.nav;
        case "risk":
          return x.r.risk;
        case "pnlPct":
          return x.r.pnlPct;
        case "mnav":
          return x.r.mnav;
        case "breakEven":
          return dist(x.r.breakEven, x.price);
        case "mnavOne":
          return dist(x.r.mnavOneAt, x.price);
      }
    };
    return list.sort((a, b) => {
      const ka = key(a);
      const kb = key(b);
      if (ka === null) return 1;
      if (kb === null) return -1;
      const d = typeof ka === "string" ? ka.localeCompare(kb as string) : (ka as number) - (kb as number);
      return sort.desc ? -d : d;
    });
  }, [all, coin, query, sort]);

  const selected = all.find((x) => x.c.id === sel) ?? rows[0] ?? null;

  const kpi = useMemo(() => {
    const withCost = rows.filter((x) => x.r.pnl !== null);
    const withMnav = rows.filter((x) => x.r.mnav !== null);
    return {
      navNow: rows.reduce((a, x) => a + x.r.navNow, 0),
      nav: rows.reduce((a, x) => a + x.r.nav, 0),
      pnl: withCost.reduce((a, x) => a + (x.r.pnl ?? 0), 0),
      under: withCost.filter((x) => (x.r.pnl ?? 0) < 0).length,
      withCost: withCost.length,
      below: withMnav.filter((x) => (x.r.mnav ?? 2) < 1).length,
      belowNow: withMnav.filter((x) => (x.r.mnavNow ?? 2) < 1).length,
      withMnav: withMnav.length,
    };
  }, [rows]);

  const setAll = (v: number) => setShocks(Object.fromEntries(SLIDERS.map((c) => [c, v])));
  const sortBy = (key: SortKey) => setSort((s) => ({ key, desc: s.key === key ? !s.desc : key !== "name" }));

  const exportCsv = useCallback(() => {
    const head = ["company", "symbol", "country", "main_coin", "holdings", "avg_cost_usd", "nav_now_usd", "nav_scenario_usd", "pnl_scenario_usd", "mnav_now", "mnav_scenario", "break_even_price", "mnav_1_price", "risk_score"];
    const lines = rows.map(({ c, r }) =>
      [c.name, c.symbol, c.country, coinLabel(r.main), r.mainAmount, c.holdings.find((h) => h.coin === r.main)?.avg_cost_usd ?? "", r.navNow.toFixed(0), r.nav.toFixed(0), r.pnl?.toFixed(0) ?? "", r.mnavNow?.toFixed(3) ?? "", r.mnav?.toFixed(3) ?? "", r.breakEven?.toFixed(2) ?? "", r.mnavOneAt?.toFixed(2) ?? "", r.risk ?? ""]
        .map((v) => `"${String(v).replace(/"/g, '""')}"`)
        .join(","),
    );
    const blob = new Blob([[head.join(","), ...lines, "", '"Powered by Coingecko API, https://www.coingecko.com/en/api"'].join("\n")], { type: "text/csv" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = "mnav-scenario.csv";
    a.click();
    URL.revokeObjectURL(a.href);
  }, [rows]);

  const Sort = ({ k, children, right = true }: { k: SortKey; children: React.ReactNode; right?: boolean }) => (
    <th className={`${th} ${right ? "text-right" : ""}`} aria-sort={sort.key === k ? (sort.desc ? "descending" : "ascending") : undefined}>
      <button type="button" onClick={() => sortBy(k)} className={`uppercase tracking-[0.12em] hover:text-foreground ${sort.key === k ? "text-accent" : ""}`}>
        {children}
        {sort.key === k ? (sort.desc ? " ↓" : " ↑") : ""}
      </button>
    </th>
  );

  return (
    <div className="grid grid-cols-1 gap-3 xl:grid-cols-12">
      <Panel
        code="LAB"
        title="mNAV Lab: what happens to treasury companies if crypto moves"
        meta={
          <span className="flex items-center gap-1.5">
            {liveAt ? <span className="live-dot size-1.5 bg-positive" aria-hidden="true" /> : null}
            {liveAt ? `PRICES LIVE, ${liveAt.slice(11, 16)} UTC` : `PRICES OF ${f.day(data.fetched_at).toUpperCase()}, ${data.fetched_at.slice(11, 16)} UTC`}
          </span>
        }
        credit="cg"
        source={["cg-simple-price", "cg-treasury-coin", "cg-treasury-entity"]}
        className="xl:col-span-12"
        i={0}
      >
        <div className="grid divide-border lg:grid-cols-[minmax(0,1.25fr)_minmax(0,1fr)] lg:divide-x">
          <div className="px-4 py-3">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="mr-1 text-[12px] tracking-[0.16em] text-muted-foreground">ALL COINS</span>
              {PRESETS.map((p) => (
                <button
                  key={p.label}
                  type="button"
                  onClick={() => setAll(p.v)}
                  className={`${chip} ${SLIDERS.every((c) => (shocks[c] ?? 0) === p.v) ? "border-accent bg-accent text-accent-foreground" : "border-border-strong text-muted-foreground hover:border-accent hover:text-accent"}`}
                >
                  {p.label} {p.v > 0 ? `+${p.v}` : p.v}%
                </button>
              ))}
            </div>
            <div className="mt-3 space-y-2">
              {SLIDERS.map((c) => {
                const v = shocks[c] ?? 0;
                const p = live[c];
                return (
                  <label key={c} className="grid grid-cols-[44px_minmax(0,1fr)_150px] items-center gap-3 text-[12px]">
                    <span className="font-semibold text-accent">{coinLabel(c)}</span>
                    <input
                      type="range"
                      min={-90}
                      max={300}
                      step={1}
                      value={v}
                      onChange={(e) => setShocks((s) => ({ ...s, [c]: Number(e.target.value) }))}
                      className="w-full accent-[var(--accent)]"
                      aria-label={`${coinLabel(c)} price change`}
                    />
                    <span className="text-right tabular-nums">
                      <span className={tone(v)}>{v > 0 ? `+${v}` : v}%</span>
                      <span className="ml-2 text-muted-foreground">{c === OTHERS ? "AVAX, BNB, HYPE..." : f.usd(p ? p * (1 + v / 100) : null, "detailed")}</span>
                    </span>
                  </label>
                );
              })}
              <label className="grid grid-cols-[44px_minmax(0,1fr)_150px] items-center gap-3 border-t border-border pt-2 text-[12px]">
                <span className="font-semibold text-link">STOCK</span>
                <input type="range" min={0} max={2} step={0.1} value={beta} onChange={(e) => setBeta(Number(e.target.value))} className="w-full accent-[var(--link)]" aria-label="Share price reaction" />
                <span className="text-right text-muted-foreground tabular-nums">
                  {beta === 0 ? "share price holds" : `moves ${beta.toFixed(1)}x the coin`}
                </span>
              </label>
            </div>
          </div>
          <div className="grid grid-cols-2 content-start divide-border border-t border-border sm:grid-cols-4 sm:divide-x lg:grid-cols-2 lg:divide-x-0 lg:border-t-0">
            {[
              { l: "Holdings value", v: f.usd(kpi.nav), n: <span className={tone(kpi.nav - kpi.navNow)}>{f.pct(kpi.navNow ? kpi.nav / kpi.navNow - 1 : null, { signed: true })} vs now</span> },
              { l: "Unrealized P&L", v: <span className={tone(kpi.pnl)}>{f.usd(kpi.pnl)}</span>, n: `${kpi.withCost} with a known cost` },
              { l: "Below cost", v: <span className={kpi.under ? "text-negative" : ""}>{kpi.under}</span>, n: `of ${kpi.withCost} companies` },
              { l: "mNAV under 1", v: <><span className={kpi.below ? "text-negative" : ""}>{kpi.below}</span><span className="text-[14px] text-muted-foreground"> of {kpi.withMnav}</span></>, n: `${kpi.belowNow} today` },
            ].map((k) => (
              <div key={k.l} className="px-4 py-3">
                <p className="text-[12px] uppercase tracking-[0.16em] text-muted-foreground">{k.l}</p>
                <p className="mt-1 text-[22px] font-medium tabular-nums">{k.v}</p>
                <p className="mt-0.5 text-[12px] text-dim">{k.n}</p>
              </div>
            ))}
          </div>
        </div>
      </Panel>

      <Panel
        id="lab-trsy"
        code="TRSY"
        title={`${rows.length} treasury companies`}
        meta={
          <span className="flex items-center gap-3">
            <button
              type="button"
              className="hover:text-foreground"
              onClick={() => {
                void navigator.clipboard.writeText(window.location.href).then(() => {
                  setCopied(true);
                  setTimeout(() => setCopied(false), 1500);
                });
              }}
            >
              {copied ? "LINK COPIED" : "COPY LINK"}
            </button>
            <button type="button" className="hover:text-foreground" onClick={exportCsv}>
              EXPORT CSV
            </button>
          </span>
        }
        className="xl:col-span-8"
        bodyClassName="flex flex-col"
        credit="cg"
        source={["cg-treasury-coin", "cg-treasury-entity", "cg-entities", "cg-simple-price"]}
        i={1}
      >
        <div className="flex flex-wrap items-center gap-1.5 border-b border-border px-3 py-2">
          {["all", ...SLIDERS].map((c) => (
            <button
              key={c}
              type="button"
              onClick={() => setCoin(c)}
              className={`${chip} ${coin === c ? "border-accent bg-accent-soft text-accent" : "border-border-strong text-muted-foreground hover:text-foreground"}`}
            >
              {c === "all" ? "ALL" : coinLabel(c)}
              {c !== "all" && change[c] !== null && change[c] !== undefined ? <span className={`ml-1.5 ${tone(change[c])}`}>{f.pct((change[c] as number) / 100, { signed: true, decimals: 1 })}</span> : null}
            </button>
          ))}
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="SEARCH COMPANY"
            aria-label="Search company"
            className="ml-auto h-6 w-40 border border-border-strong bg-[#050607] px-2 text-[12px] uppercase placeholder:text-dim focus:border-accent focus:outline-none"
          />
        </div>
        {coin !== "all" && heads[coin] ? <CoinHeader h={heads[coin]} price={live[coin] ?? null} change={change[coin] ?? null} /> : null}
        {/* on wide screens the table fills the height the cushion panel gives the row, and scrolls */}
        <div className="xl:relative xl:min-h-[420px] xl:flex-1">
        <div className="max-h-[620px] overflow-auto xl:absolute xl:inset-0 xl:max-h-none">
          <table className="w-full text-[12px]">
            <thead className="sticky top-0 z-10 bg-panel-head">
              <tr>
                <Sort k="name" right={false}>
                  Company
                </Sort>
                <th className={`${th} text-right`}>Holdings</th>
                <Sort k="nav">Value</Sort>
                <Sort k="risk">Risk</Sort>
                <Sort k="pnlPct">P&amp;L</Sort>
                <Sort k="mnav">mNAV</Sort>
                <Sort k="breakEven">To cost</Sort>
                <Sort k="mnavOne">To mNAV 1</Sort>
              </tr>
            </thead>
            <tbody>
              {(full || query ? rows : rows.slice(0, FIRST_ROWS)).map(({ c, r, price }) => {
                const active = selected?.c.id === c.id;
                const toCost = dist(r.breakEven, price);
                const toOne = dist(r.mnavOneAt, price);
                return (
                  <tr
                    key={c.id}
                    onClick={() => setSel(c.id)}
                    className={`cursor-pointer border-t border-border transition-colors ${active ? "bg-accent-soft [&_.text-muted-foreground]:text-[#8e96a3]" : "hover:bg-muted/60"}`}
                  >
                    <td className={`${td} max-w-[240px]`}>
                      <span className="flex items-center gap-2">
                        <Logo src={c.logo} name={c.name} size={16} />
                        <span className="w-[72px] shrink-0 truncate font-semibold text-accent">{c.symbol.replace(/\.US$/, "")}</span>
                        <span className="truncate">{c.name}</span>
                      </span>
                    </td>
                    <td className={tdNum}>
                      {f.sol(r.mainAmount)} <span className="text-muted-foreground">{coinLabel(r.main)}</span>
                    </td>
                    <td className={tdNum}>{f.usd(r.nav)}</td>
                    <td className={tdNum}>
                      <Risk score={r.risk} partial={r.riskParts.cost === null || r.riskParts.valuation === null} />
                    </td>
                    <td className={`${tdNum} ${tone(r.pnlPct)}`}>{f.pct(r.pnlPct, { signed: true, decimals: 0 })}</td>
                    <td className={`${tdNum} ${mnavTone(r.mnav)}`} title={r.mnav !== null && r.mnav > HIGH_MNAV ? `${f.ratio(r.mnav)}: crypto is a small part of this company, so mNAV says little here` : undefined}>
                      {r.mnav !== null && r.mnav > HIGH_MNAV ? `${HIGH_MNAV}x+` : f.ratio(r.mnav)}
                    </td>
                    <td className={`${tdNum} ${toCost === null ? "" : toCost > 0 ? "text-negative" : "text-muted-foreground"}`}>{f.pct(toCost, { signed: true, decimals: 0 })}</td>
                    <td className={`${tdNum} ${toOne === null ? "" : toOne > 0 ? "text-negative" : "text-muted-foreground"}`}>{toOne !== null && toOne > 9.99 ? ">+999%" : f.pct(toOne, { signed: true, decimals: 0 })}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          {!full && !query && rows.length > FIRST_ROWS ? (
            <button type="button" onClick={() => setFull(true)} className="w-full border-t border-border py-1.5 text-[12px] uppercase tracking-wider text-muted-foreground hover:bg-muted/60 hover:text-foreground">
              Show all {rows.length}
            </button>
          ) : null}
        </div>
        </div>
        <p className="border-t border-border px-3 py-2 font-sans text-[12px] text-dim">
          {RISK_NOTE} To cost: how far the main coin can move before holdings are worth what was paid. To mNAV 1: how far it can move before the company is valued at its crypto, share
          price unchanged. Red means that line is already crossed.
        </p>
      </Panel>

      {selected ? (
        <Panel code="CUSH" title={selected.c.name} meta={`Cushion: how far ${coinLabel(selected.r.main)} can fall before the company is below cost, or valued under its crypto`} credit="cg" source={["cg-treasury-entity", "cg-transactions", "cg-simple-price"]} className="xl:col-span-4 xl:self-start" i={2}>
          <dl className="grid grid-cols-2 border-b border-border text-[12px]">
            {[
              { l: "mNAV now", v: f.ratio(selected.r.mnavNow), cls: mnavTone(selected.r.mnavNow) },
              { l: "In scenario", v: f.ratio(selected.r.mnav), cls: mnavTone(selected.r.mnav) },
              { l: `Cost per ${coinLabel(selected.r.main)}`, v: f.usd(selected.r.breakEven, "detailed") },
              { l: "mNAV 1 at", v: f.usd(selected.r.mnavOneAt, "detailed") },
              {
                l: "Risk score",
                v: selected.r.risk === null ? "--" : `${selected.r.risk} ${riskLevel(selected.r.risk)}`,
                cls: selected.r.risk === null ? "" : selected.r.risk >= 67 ? "text-negative" : selected.r.risk >= 34 ? "text-accent" : "text-positive",
              },
              {
                l: "From cost / valuation",
                v: [selected.r.riskParts.cost, selected.r.riskParts.valuation].map((x) => (x === null ? "--" : Math.round(x * 100))).join(" / "),
              },
              { l: "Holdings value", v: f.usd(selected.r.nav) },
              { l: "Unrealized P&L", v: f.usd(selected.r.pnl), cls: tone(selected.r.pnl) },
            ].map((k, i) => (
              <div key={k.l} className={`px-3 py-2 ${i % 2 ? "border-l border-border" : ""} ${i > 1 ? "border-t border-border" : ""}`}>
                <dt className="text-[12px] uppercase tracking-[0.14em] text-muted-foreground">{k.l}</dt>
                <dd className={`mt-0.5 text-[15px] tabular-nums ${k.cls ?? ""}`}>{k.v}</dd>
              </div>
            ))}
          </dl>
          <OnchainCheck checks={checks[selected.c.id]} main={selected.r.main} />
          <div className="px-2 py-2">
            <p className="px-1 pb-1 text-[12px] tracking-[0.14em] text-muted-foreground">RISK AS {coinLabel(selected.r.main)} MOVES</p>
            <Curve c={selected.c} base={base} live={live} s={scenario} />
          </div>
          <PurchaseHistory id={selected.c.id} coin={selected.r.main} livePrice={live[selected.r.main] ?? null} />
          {selected.c.page ? (
            <Link href={`/entity/${selected.c.id}`} className="block border-t border-border px-3 py-2 text-[12px] tracking-wider text-accent hover:bg-accent-soft">
              FILINGS AND ON-CHAIN CHECK &rarr;
            </Link>
          ) : null}
        </Panel>
      ) : null}
    </div>
  );
}

/**
 * Next to the Cushion: how much of each reported coin sits at the company's addresses, and for SOL how much is in active stake accounts and in liquid staking tokens.
 * A fact about the addresses; it does not change the risk score.
 */
function OnchainCheck({ checks, main }: { checks?: ChainCheck[]; main: string }) {
  if (!checks?.length) return <p className="border-b border-border px-3 py-2 text-[12px] text-dim">On-chain: not attributed yet.</p>;
  const list = [...checks].sort((a, b) => Number(b.coin === main) - Number(a.coin === main));
  const sol = list.some((c) => c.staked !== null && c.staked > 0);
  return (
    <div className="border-b border-border px-3 py-2 text-[12px]" data-source={dataSource(list.some((c) => c.coin === "solana") ? SOL_ONCHAIN : [], list.some((c) => c.coin !== "solana") ? OTHER_CHAINS : [])} data-source-at="title">
      <p className="uppercase tracking-[0.14em] text-muted-foreground">On-chain check</p>
      <ul className="mt-1 space-y-0.5 tabular-nums">
        {list.map((c) => (
          <li key={c.coin}>
            <span className="text-foreground">{f.pct(c.coverage, { decimals: 1 })}</span> of reported {c.unit} at its addresses.
            {c.staked !== null ? (
              <span className="block">
                Of that, <span className="text-foreground">{f.pct(c.staked, { decimals: 1 })}</span> in active stake accounts
                {c.lst !== null ? (
                  <>
                    {" "}
                    and <span className="text-foreground">{f.pct(c.lst, { decimals: 1 })}</span> in liquid staking tokens
                  </>
                ) : null}
                .
              </span>
            ) : null}
          </li>
        ))}
      </ul>
      <p className="mt-1 text-dim">{sol ? "Unstaking ends with the current epoch, at most about a day now. " : ""}Not part of the risk score.</p>
    </div>
  );
}
