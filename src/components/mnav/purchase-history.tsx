"use client";

import { useEffect, useState } from "react";
import { CgCredit } from "@/components/cg";
import type { PurchaseRow } from "@/lib/data";
import * as f from "@/lib/format";
import { coinLabel } from "@/lib/mnav";

type Data = { rows: PurchaseRow[]; prices: Record<string, [string, number][]> };

/** Every reported purchase of a company's main coin: price line, one dot per purchase, running average cost. */
export function PurchaseHistory({ id, coin, livePrice, heading = true }: { id: string; coin: string; livePrice: number | null; heading?: boolean }) {
  const [data, setData] = useState<Data | null | "none">(null);

  useEffect(() => {
    const ctl = new AbortController();
    setData(null);
    fetch(`/api/treasury/${id}`, { signal: ctl.signal })
      .then((r) => (r.ok ? r.json() : { none: true }))
      .then((d) => setData(d.none ? "none" : d))
      .catch(() => {});
    return () => ctl.abort();
  }, [id]);

  if (data === null) return <p className="px-3 py-3 text-xs text-dim">Loading purchases...</p>;
  const rows = data === "none" ? [] : data.rows.filter((r) => r[1] === coin);
  if (data === "none" || !rows.length) return <p className="px-3 py-3 font-sans text-xs text-muted-foreground">CoinGecko lists no {coinLabel(coin)} purchases for this company.</p>;

  const prices = data.prices[coin] ?? [];
  const buys = rows.filter((r) => r[3] > 0);
  const sells = rows.filter((r) => r[3] < 0);
  // running average cost after each purchase (sales do not change it)
  let amt = 0;
  let paid = 0;
  const avgLine: [number, number][] = [];
  for (const r of buys) {
    if (r[5] === null) continue;
    amt += r[3];
    paid += r[5];
    avgLine.push([Date.parse(r[0]), paid / amt]);
  }
  const avg = amt > 0 ? paid / amt : null;

  const W = 320;
  const H = 150;
  const pad = { l: 38, r: 8, t: 10, b: 4 };
  const pctX = (v: number) => `${(v / W) * 100}%`;
  const pctY = (v: number) => `${(v / H) * 100}%`;
  const tick = "pointer-events-none absolute text-xs whitespace-nowrap text-muted-foreground tabular-nums";
  const t0 = Date.parse(rows[0][0]) - 7 * 86_400_000;
  const t1 = Date.now();
  const ymax = Math.max(...prices.map((p) => p[1]), ...rows.map((r) => r[6] ?? 0), livePrice ?? 0) * 1.08;
  const xs = (t: number) => pad.l + ((t - t0) / (t1 - t0)) * (W - pad.l - pad.r);
  const ys = (y: number) => pad.t + (1 - y / ymax) * (H - pad.t - pad.b);
  const pricePath = prices.map(([d, p], i) => `${i ? "L" : "M"}${xs(Date.parse(d)).toFixed(1)},${ys(p).toFixed(1)}`).join(" ");
  const avgPath = avgLine.map(([t, a], i) => `${i ? `H${xs(t).toFixed(1)}V` : `M${xs(t).toFixed(1)},`}${ys(a).toFixed(1)}`).join(" ") + (avgLine.length ? ` H${xs(t1).toFixed(1)}` : "");
  const dot = (v: number | null) => Math.min(6, Math.max(1.6, 1.2 + Math.log10(Math.max((v ?? 0) / 1e6, 1)) * 1.3));
  // round price lines: 50, 100, 150 rather than 64.86, 129.72
  const raw = ymax / 4;
  const mag = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 2, 2.5, 5, 10].map((k) => k * mag).sort((a, b) => Math.abs(Math.floor(ymax / a) - 4) - Math.abs(Math.floor(ymax / b) - 4))[0];
  const ticks = Array.from({ length: Math.floor(ymax / step) }, (_, i) => (i + 1) * step);
  const startLabel = f.monthYear(t0 + 7 * 86_400_000);
  const years = [...new Set(rows.map((r) => r[0].slice(0, 4)))].map(Number);
  const yearTicks = Array.from({ length: Math.max(...years) - Math.min(...years) + 2 }, (_, i) => Math.min(...years) + i).filter((y) => Date.UTC(y, 0, 1) > t0 && Date.UTC(y, 0, 1) < t1);
  const vsAvg = avg && livePrice ? livePrice / avg - 1 : null;
  const recent = [...rows].reverse().slice(0, 5);
  const estimated = rows.some((r) => r[7] === "price");
  const fixed = rows.some((r) => r[7] === "fixed");

  return (
    <div className={heading ? "border-t border-border" : ""}>
      {heading && <p className="px-3 pt-2 text-xs text-muted-foreground">Every {coinLabel(coin)} purchase</p>}
      <p className="px-3 pt-1 font-sans text-xs">
        {buys.length} buy{buys.length === 1 ? "" : "s"}{sells.length ? `, ${sells.length} sell${sells.length === 1 ? "" : "s"}` : ""} since {rows[0][0].slice(0, 4)}. Average purchase price <span className="text-positive">{f.usd(avg, "detailed")}</span>, now{" "}
        <span className={vsAvg !== null && vsAvg < 0 ? "text-negative" : "text-foreground"}>{f.usd(livePrice, "detailed")}</span>
        {vsAvg !== null && <span className="text-muted-foreground"> ({f.pct(vsAvg, { signed: true, decimals: 0 })})</span>}.
      </p>
      <div className="mx-auto mt-1 w-full max-w-[560px] px-2">
        <div className="relative">
          <svg viewBox={`0 0 ${W} ${H}`} className="block w-full" role="img" aria-label={`${coinLabel(coin)} price, purchases and average cost`}>
            {ticks.map((v) => (
              <g key={v}>
                <line x1={pad.l} x2={W - pad.r} y1={ys(v)} y2={ys(v)} className="stroke-border" />
              </g>
            ))}
            <line x1={pad.l} x2={W - pad.r} y1={ys(0)} y2={ys(0)} className="stroke-border-strong" />
            <path d={pricePath} fill="none" className="stroke-muted-foreground" strokeWidth={1} />
            {avgPath && <path d={avgPath} fill="none" className="stroke-positive" strokeWidth={1.2} strokeDasharray="3 2" />}
            {rows.map((r, i) =>
              r[6] === null ? null : (
                <circle key={i} cx={xs(Date.parse(r[0]))} cy={ys(r[6])} r={dot(r[5])} className={r[3] > 0 ? "fill-accent/70 stroke-accent" : "fill-negative/70 stroke-negative"} strokeWidth={0.5}>
                  <title>{`${f.day(r[0])}: ${r[3] > 0 ? "bought" : "sold"} ${Math.abs(r[3]).toLocaleString("en-US")} ${coinLabel(coin)} at ${f.usd(r[6], "detailed")}`}</title>
                </circle>
              ),
            )}
            {livePrice !== null && <circle cx={xs(t1)} cy={ys(livePrice)} r={2.5} className="fill-foreground" />}
          </svg>
          {/* labels are HTML over the chart, so they stay 12 px however wide it is drawn */}
          {ticks.map((v) => (
            <span key={v} className={`${tick} -translate-x-full -translate-y-1/2`} style={{ left: pctX(pad.l - 4), top: pctY(ys(v)) }}>
              {v >= 1000 ? f.usd(v) : `$${Number(v.toFixed(2))}`}
            </span>
          ))}
        </div>
        <div className="relative h-4 text-xs text-muted-foreground">
          <span className="absolute" style={{ left: pctX(pad.l) }}>
            {startLabel}
          </span>
          {yearTicks
            .filter((y) => xs(Date.UTC(y, 0, 1)) - pad.l > 40 && W - pad.r - xs(Date.UTC(y, 0, 1)) > 30)
            .map((y) => (
              <span key={y} className="absolute -translate-x-1/2" style={{ left: pctX(xs(Date.UTC(y, 0, 1))) }}>
                {y}
              </span>
            ))}
          <span className="absolute -translate-x-full" style={{ left: pctX(W - pad.r) }}>
            now
          </span>
        </div>
      </div>
      <p className="flex flex-wrap gap-x-3 px-3 pb-1 text-xs text-muted-foreground">
        <span>
          <span className="text-accent">&#9679;</span> buy
        </span>
        {sells.length > 0 && (
          <span>
            <span className="text-negative">&#9679;</span> sell
          </span>
        )}
        <span>
          <span className="text-positive">- -</span> average purchase price
        </span>
        <span>── {coinLabel(coin)} price</span>
      </p>
      <table className="w-full text-xs">
        <thead className="sr-only">
          <tr>
            <th>Date</th>
            <th>{coinLabel(coin)} bought or sold</th>
            <th>Price</th>
            <th>Filing</th>
          </tr>
        </thead>
        <tbody>
          {recent.map((r, i) => (
            <tr key={i} className="border-t border-border">
              <td className="px-3 py-1 whitespace-nowrap text-muted-foreground tabular-nums">{f.day(r[0])}</td>
              <td className={`px-2 py-1 text-right tabular-nums ${r[3] > 0 ? "text-positive" : "text-negative"}`}>
                {r[3] > 0 ? "+" : "−"}
                {Math.abs(r[3]).toLocaleString("en-US", { maximumFractionDigits: 2 })}
              </td>
              <td className="px-2 py-1 text-right tabular-nums">
                {f.usd(r[6], "detailed")}
                {r[7] === "price" ? "*" : r[7] === "fixed" ? <span title={`CoinGecko lists ${f.usd(r[9] ?? null)} for this purchase, over 2x off that day's price, so it is valued at the day's price.`}>†</span> : ""}
              </td>
              <td className="px-3 py-1 text-right">
                {r[8] ? (
                  <a href={r[8]} target="_blank" rel="noopener noreferrer" className="text-link hover:underline">
                    Filing
                  </a>
                ) : null}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className="border-t border-border px-3 py-1.5 text-xs text-dim">
        {estimated ? "* valued at that day's price where CoinGecko gives no USD value. " : ""}
        {fixed ? "† CoinGecko's USD value implies a price over 2x off that day's market, so the day's price is used. " : ""}
        <CgCredit />
      </p>
    </div>
  );
}
