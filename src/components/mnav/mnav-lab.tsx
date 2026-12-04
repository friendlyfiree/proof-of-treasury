"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import { Logo } from "@/components/logo";
import { Panel } from "@/components/terminal/panel";
import type { MnavCompany, MnavData } from "@/lib/data";
import * as f from "@/lib/format";
import { COINS, OTHERS, type Prices, type Result, type Scenario, coinLabel, riskLevel, simulate, stressCurve } from "@/lib/mnav";
import { RISK_NOTE, Risk, TERMS } from "@/components/ui";
import { Kpi } from "@/components/terminal/panel";
import { CgLogo } from "@/components/cg";
import { afterLoad } from "@/lib/after-load";
import { PurchaseHistory } from "./purchase-history";

type SortKey = "nav" | "risk" | "pnlPct" | "mnav" | "breakEven" | "mnavOne" | "name";
type Row = { c: MnavCompany; r: Result; price: number | null };

const PRESETS = [
  { label: "Crash", v: -50 },
  { label: "Bear", v: -25 },
  { label: "Now", v: 0 },
  { label: "Bull", v: 50 },
  { label: "Double", v: 100 },
];

const th = "h-9 px-2.5 text-left text-xs font-medium text-muted-foreground whitespace-nowrap select-none";
const td = "px-2.5 py-2 whitespace-nowrap";
const tdNum = `${td} text-right tabular-nums`;
const chip = "h-7 border px-2.5 text-xs transition-colors duration-150";
const FIRST = 25;

const dist = (target: number | null, price: number | null) => (target !== null && price ? target / price - 1 : null);
const tone = (x: number | null, flip = false) => (x === null || x === 0 ? "" : (x > 0) !== flip ? "text-positive" : "text-negative");
const mnavTone = (m: number | null) => (m === null ? "text-dim" : m < 1 ? "text-negative" : m < 1.5 ? "text-partial" : "text-foreground");

const SLIDERS: string[] = [...COINS, OTHERS];

function readUrl(): { shocks: Record<string, number>; beta: number; coin: string; sel: string | null } {
  const q = new URLSearchParams(window.location.search);
  const shocks: Record<string, number> = {};
  for (const c of SLIDERS) {
    const v = Number(q.get(coinLabel(c).toLowerCase()));
    if (Number.isFinite(v) && v !== 0) shocks[c] = Math.max(-90, Math.min(300, v));
  }
  const raw = q.get("beta");
  const beta = raw === null ? 1 : Number(raw); // default: the share price follows its main coin
  return { shocks, beta: Number.isFinite(beta) ? Math.max(0, Math.min(2, beta)) : 1, coin: q.get("coin") ?? "all", sel: q.get("sel") };
}

function Curve({ c, base, live, s }: { c: MnavCompany; base: Prices; live: Prices; s: Scenario }) {
  const pts = useMemo(() => stressCurve(c, base, live, s), [c, base, live, s]);
  const r = simulate(c, base, live, s);
  const W = 320;
  const H = 150;
  const pad = { l: 30, r: 8, t: 10, b: 4 };
  const xs = (x: number) => pad.l + ((x + 80) / 280) * (W - pad.l - pad.r);
  const pctX = (v: number) => `${(v / W) * 100}%`;
  const pctY = (v: number) => `${(v / H) * 100}%`;
  const tick = "pointer-events-none absolute text-xs whitespace-nowrap tabular-nums";
  if (!pts.some((p) => p.risk !== null)) {
    return <p className="px-3 py-4 font-sans text-xs text-muted-foreground">CoinGecko has neither cost nor mNAV for this company, so there is no risk score.</p>;
  }
  const ys = (y: number) => pad.t + (1 - y / 100) * (H - pad.t - pad.b);
  const path = pts.filter((p) => p.risk !== null).map((p, i) => `${i ? "L" : "M"}${xs(p.shock).toFixed(1)},${ys(p.risk!).toFixed(1)}`).join(" ");
  const price = live[r.main] ?? null;
  const marks = [
    { x: s.shocks[r.main] ?? 0, label: "Scenario", cls: "stroke-accent", text: "fill-accent" },
    { x: (dist(r.breakEven, price) ?? NaN) * 100, label: "Cost", cls: "stroke-positive", text: "fill-positive" },
    { x: (dist(r.mnavOneAt, price) ?? NaN) * 100, label: "mNAV 1", cls: "stroke-negative", text: "fill-negative" },
  ].filter((m) => Number.isFinite(m.x) && m.x >= -80 && m.x <= 200);
  return (
    <div className="mx-auto w-full max-w-[560px]">
      <div className="relative">
        <svg viewBox={`0 0 ${W} ${H}`} className="block w-full" role="img" aria-label={`Risk score of ${c.name} as ${coinLabel(r.main)} moves`}>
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
              <line x1={xs(m.x)} x2={xs(m.x)} y1={pad.t} y2={H - pad.b} className={m.cls} strokeDasharray={m.label === "Scenario" ? undefined : "2 3"} />
            </g>
          ))}
        </svg>
        {/* labels are HTML over the chart, so they stay 12 px however wide it is drawn */}
        {[0, 34, 67, 100].map((v) => (
          <span key={v} className={`${tick} -translate-x-full -translate-y-1/2 text-muted-foreground`} style={{ left: pctX(pad.l - 4), top: pctY(ys(v)) }}>
            {v}
          </span>
        ))}
        <span className={`${tick} -translate-x-full -translate-y-full text-negative`} style={{ left: pctX(W - pad.r - 2), top: pctY(ys(67) - 1) }}>
          High risk
        </span>
        {marks.map((m, i) => (
          <span key={m.label} className={`${tick} ${m.label === "Scenario" ? "text-accent" : m.label === "Cost" ? "text-positive" : "text-negative"}`} style={{ left: pctX(xs(m.x) + 3), top: pctY(pad.t + i * 14) }}>
            {m.label}
          </span>
        ))}
      </div>
      <div className="relative h-4 text-xs text-muted-foreground tabular-nums">
        {[-80, -40, 0, 50, 100, 200].map((x) => (
          <span key={x} className={`absolute ${x === 200 ? "-translate-x-full" : "-translate-x-1/2"}`} style={{ left: pctX(xs(x)) }}>
            {x > 0 ? `+${x}` : x}%
          </span>
        ))}
      </div>
    </div>
  );
}

export function MnavLab({ data }: { data: MnavData }) {
  const base: Prices = useMemo(() => Object.fromEntries(Object.entries(data.prices).map(([k, v]) => [k, v.usd])), [data.prices]);
  const [live, setLive] = useState<Prices>(base);
  const [change, setChange] = useState<Record<string, number | null>>(() => Object.fromEntries(Object.entries(data.prices).map(([k, v]) => [k, v.change_24h])));
  const [liveAt, setLiveAt] = useState<string | null>(null);
  const [shocks, setShocks] = useState<Record<string, number>>({});
  const [beta, setBeta] = useState(1);
  const [coin, setCoin] = useState("all");
  const [query, setQuery] = useState("");
  const [sort, setSort] = useState<{ key: SortKey; desc: boolean }>({ key: "nav", desc: true });
  const [sel, setSel] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [more, setMore] = useState(false);
  const [ready, setReady] = useState(false);

  // scenario from the URL, so a shared link opens the same view
  useEffect(() => {
    const u = readUrl();
    setShocks(u.shocks);
    setBeta(u.beta);
    setCoin(u.coin);
    setSel(u.sel);
    setReady(true);
  }, []);

  // live prices, refreshed every minute
  useEffect(() => {
    let alive = true;
    const load = () =>
      fetch("/api/prices")
        .then((r) => (r.ok ? r.json() : null))
        .then((d: { live: boolean; at: string; prices: Record<string, { usd: number | null; change_24h: number | null }> } | null) => {
          if (!alive || !d?.live) return;
          setLive((p) => ({ ...p, ...Object.fromEntries(Object.entries(d.prices).filter(([, v]) => v.usd).map(([k, v]) => [k, v.usd])) }));
          setChange((p) => ({ ...p, ...Object.fromEntries(Object.entries(d.prices).map(([k, v]) => [k, v.change_24h])) }));
          setLiveAt(d.at);
        })
        .catch(() => {});
    const cancel = afterLoad(load);
    const t = setInterval(load, 60_000);
    return () => {
      alive = false;
      cancel();
      clearInterval(t);
    };
  }, []);

  const scenario: Scenario = useMemo(() => ({ shocks, beta }), [shocks, beta]);

  useEffect(() => {
    if (!ready) return; // do not overwrite a shared link before it has been read
    const q = new URLSearchParams();
    for (const c of SLIDERS) if (shocks[c]) q.set(coinLabel(c).toLowerCase(), String(shocks[c]));
    if (beta !== 1) q.set("beta", String(beta));
    if (coin !== "all") q.set("coin", coin);
    if (sel) q.set("sel", sel);
    const s = q.toString();
    window.history.replaceState(null, "", s ? `?${s}` : window.location.pathname);
  }, [ready, shocks, beta, coin, sel]);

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
    const blob = new Blob([[head.join(","), ...lines, "", '"Data provided by CoinGecko, https://www.coingecko.com/en/api"'].join("\n")], { type: "text/csv" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = "mnav-scenario.csv";
    a.click();
    URL.revokeObjectURL(a.href);
  }, [rows]);

  const Sort = ({ k, children, right = true, note }: { k: SortKey; children: React.ReactNode; right?: boolean; note?: string }) => (
    <th className={`${th} ${right ? "text-right" : ""}`} aria-sort={sort.key === k ? (sort.desc ? "descending" : "ascending") : undefined}>
      <button type="button" onClick={() => sortBy(k)} title={note} className={`hover:text-foreground ${note ? "underline decoration-dim decoration-dotted underline-offset-4" : ""} ${sort.key === k ? "text-foreground" : ""}`}>
        {children}
        {sort.key === k ? (sort.desc ? " ↓" : " ↑") : ""}
      </button>
    </th>
  );

  return (
    <div className="grid grid-cols-1 gap-3 xl:grid-cols-12">
      <Panel
       
        title="mNAV Lab: what happens to treasury companies if crypto moves"
        meta={
          <span className="flex items-center gap-1.5">
            <span className="size-1.5 bg-positive" aria-hidden="true" />
            {liveAt ? `Prices live, ${liveAt.slice(11, 16)} UTC` : `Prices of ${f.day(data.fetched_at)}`} &middot; <CgLogo height={13} />
          </span>
        }
        className="xl:col-span-12"
        i={0}
      >
        <div className="grid divide-border lg:grid-cols-[minmax(0,1.25fr)_minmax(0,1fr)] lg:divide-x">
          <div className="px-4 py-3">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="mr-1 text-xs text-muted-foreground">All coins</span>
              {PRESETS.map((p) => (
                <button
                  key={p.label}
                  type="button"
                  onClick={() => setAll(p.v)}
                  className={`${chip} ${SLIDERS.every((c) => (shocks[c] ?? 0) === p.v) ? "border-accent bg-accent text-accent-foreground" : "border-border-strong text-muted-foreground hover:border-accent hover:text-accent"}`}
                >
                  {p.label} {p.v > 0 ? `+${p.v}` : p.v < 0 ? `−${-p.v}` : p.v}%
                </button>
              ))}
            </div>
            <div className="mt-3 space-y-2">
              {SLIDERS.map((c) => {
                const v = shocks[c] ?? 0;
                const p = live[c];
                return (
                  <label key={c} className="grid grid-cols-[44px_minmax(0,1fr)_150px] items-center gap-3 text-xs">
                    <span className="font-semibold">{coinLabel(c)}</span>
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
                      <span className={tone(v)}>{v > 0 ? `+${v}` : v < 0 ? `−${-v}` : v}%</span>
                      <span className="ml-2 text-muted-foreground">{c === OTHERS ? "AVAX, BNB, HYPE..." : f.usd(p ? p * (1 + v / 100) : null, "detailed")}</span>
                    </span>
                  </label>
                );
              })}
              <label className="grid grid-cols-[44px_minmax(0,1fr)_150px] items-center gap-3 border-t border-border pt-2 text-xs">
                <span className="font-semibold">Stock</span>
                <input type="range" min={0} max={2} step={0.1} value={beta} onChange={(e) => setBeta(Number(e.target.value))} className="w-full accent-[var(--link)]" aria-label="Share price reaction" />
                <span className="text-right text-muted-foreground tabular-nums">
                  {beta === 0 ? "share price holds" : `moves ${beta.toFixed(1)}x the coin`}
                </span>
              </label>
            </div>
          </div>
          <div className="border-t border-border px-4 py-2 lg:border-t-0">
            <Kpi label="Holdings value" value={f.usd(kpi.nav)} note={<span className={tone(kpi.nav - kpi.navNow)}>{f.pct(kpi.navNow ? kpi.nav / kpi.navNow - 1 : null, { signed: true })} against today</span>} />
            <Kpi label="Unrealized profit or loss" value={<span className={tone(kpi.pnl)}>{f.usd(kpi.pnl)}</span>} note={`${kpi.withCost} companies with a known cost`} />
            <Kpi label="Below cost" value={<span className={kpi.under ? "text-negative" : ""}>{kpi.under}</span>} note={`of ${kpi.withCost} companies`} />
            <Kpi label="mNAV below 1" value={<span className={kpi.below ? "text-negative" : ""}>{kpi.below}</span>} note={`of ${kpi.withMnav}; ${kpi.belowNow} at today's prices`} />
          </div>
        </div>
      </Panel>

      <Panel
       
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
              {copied ? "Link copied" : "Copy link"}
            </button>
            <button type="button" className="hover:text-foreground" onClick={exportCsv}>
              Export CSV
            </button>
          </span>
        }
        className="xl:col-span-8"
        i={1}
      >
        <div className="flex flex-wrap items-center gap-1.5 border-b border-border px-3 py-2">
          {["all", ...SLIDERS].map((c) => (
            <button
              key={c}
              type="button"
              onClick={() => setCoin(c)}
              className={`${chip} ${coin === c ? "border-foreground text-foreground" : "border-border-strong text-muted-foreground hover:text-foreground"}`}
            >
              {c === "all" ? "All" : coinLabel(c)}
              {c !== "all" && change[c] !== null && change[c] !== undefined ? <span className={`ml-1.5 ${tone(change[c])}`}>{f.pct((change[c] as number) / 100, { signed: true, decimals: 1 })}</span> : null}
            </button>
          ))}
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search company"
            aria-label="Search company"
            className="ml-auto h-7 w-44 border border-border-strong bg-background px-2 text-xs placeholder:text-dim focus:border-accent focus:outline-none"
          />
        </div>
        <div className="max-h-[620px] overflow-auto">
          <table className="w-full text-xs">
            <thead className="sticky top-0 z-10 bg-panel-head">
              <tr>
                <Sort k="name" right={false}>
                  Company
                </Sort>
                <th className={`${th} text-right`}>Holdings</th>
                <Sort k="nav">Value</Sort>
                <Sort k="risk" note={TERMS.risk}>Risk</Sort>
                <Sort k="pnlPct">Profit</Sort>
                <Sort k="mnav" note={TERMS.mnav}>mNAV</Sort>
                <Sort k="breakEven">To cost</Sort>
                <Sort k="mnavOne">To mNAV 1</Sort>
              </tr>
            </thead>
            <tbody>
              {(more || query || coin !== "all" ? rows : rows.slice(0, FIRST)).map(({ c, r, price }) => {
                const active = selected?.c.id === c.id;
                const toCost = dist(r.breakEven, price);
                const toOne = dist(r.mnavOneAt, price);
                return (
                  <tr
                    key={c.id}
                    onClick={() => setSel(c.id)}
                    className={`cursor-pointer border-t border-border transition-colors ${active ? "bg-accent-soft" : "hover:bg-muted/60"}`}
                  >
                    <td className={`${td} max-w-[240px]`}>
                      <span className="flex items-center gap-2">
                        <Logo src={c.logo} name={c.name} size={16} />
                        <span className="w-[72px] shrink-0 truncate font-semibold">{c.symbol.replace(/\.US$/, "")}</span>
                        <span className="truncate text-muted-foreground">{c.name}</span>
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
                    <td className={`${tdNum} ${mnavTone(r.mnav)}`}>{f.ratio(r.mnav)}</td>
                    <td className={`${tdNum} ${toCost === null ? "" : toCost > 0 ? "text-negative" : "text-muted-foreground"}`}>{f.pct(toCost, { signed: true, decimals: 0 })}</td>
                    <td className={`${tdNum} ${toOne === null ? "" : toOne > 0 ? "text-negative" : "text-muted-foreground"}`}>{f.pct(toOne, { signed: true, decimals: 0 })}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        {!more && !query && coin === "all" && rows.length > FIRST ? (
          <div className="border-t border-border px-3 py-2.5">
            <button type="button" onClick={() => setMore(true)} className="border border-border-strong px-3 py-1 text-xs text-muted-foreground hover:border-foreground hover:text-foreground">
              Show all {rows.length} companies
            </button>
          </div>
        ) : null}
        <p className="border-t border-border px-3 py-2 font-sans text-xs text-dim">
          {RISK_NOTE} To cost: how far the main coin can move before holdings are worth what was paid. To mNAV 1: how far it can move before the company is valued at its crypto, share
          price unchanged. Red means that line is already crossed.
        </p>
      </Panel>

      {selected ? (
        <Panel title={selected.c.name} meta={`${coinLabel(selected.r.main)} stress test`} className="xl:col-span-4 xl:self-start" i={2}>
          <dl className="border-b border-border px-3 py-1.5 text-sm">
            {[
              { l: "mNAV now", v: f.ratio(selected.r.mnavNow), cls: mnavTone(selected.r.mnavNow) },
              { l: "In scenario", v: f.ratio(selected.r.mnav), cls: mnavTone(selected.r.mnav) },
              { l: `Cost per ${coinLabel(selected.r.main)}`, v: f.usd(selected.r.breakEven, "detailed") },
              { l: "mNAV 1 at", v: f.usd(selected.r.mnavOneAt, "detailed") },
              {
                l: "Risk score",
                v: selected.r.risk === null ? "--" : `${selected.r.risk}, ${riskLevel(selected.r.risk)?.toLowerCase()}`,
                cls: selected.r.risk === null ? "" : selected.r.risk >= 67 ? "text-negative" : selected.r.risk >= 34 ? "text-accent" : "text-positive",
              },
              {
                l: "From cost / valuation",
                v: [selected.r.riskParts.cost, selected.r.riskParts.valuation].map((x) => (x === null ? "--" : Math.round(x * 100))).join(" / "),
              },
              { l: "Holdings value", v: f.usd(selected.r.nav) },
              { l: "Unrealized P&L", v: f.usd(selected.r.pnl), cls: tone(selected.r.pnl) },
            ].map((k) => (
              <div key={k.l} className="flex items-baseline gap-2 py-1">
                <dt className="shrink-0 text-muted-foreground">{k.l}</dt>
                <span className="min-w-3 flex-1 translate-y-[-3px] border-b border-dotted border-border-strong" aria-hidden="true" />
                <dd className={`shrink-0 tabular-nums ${k.cls ?? ""}`}>{k.v}</dd>
              </div>
            ))}
          </dl>
          <div className="px-2 py-2">
            <p className="px-1 pb-1 text-xs text-muted-foreground">Risk as {coinLabel(selected.r.main)} moves</p>
            <Curve c={selected.c} base={base} live={live} s={scenario} />
          </div>
          <PurchaseHistory id={selected.c.id} coin={selected.r.main} livePrice={live[selected.r.main] ?? null} />
          {selected.c.page ? (
            <Link href={`/entity/${selected.c.id}`} className="block border-t border-border px-3 py-2.5 text-sm underline-offset-4 hover:underline">
              Filings and on-chain check
            </Link>
          ) : null}
        </Panel>
      ) : null}
    </div>
  );
}
