"use client";

import { useEffect, useRef, useState } from "react";
import { CgCredit } from "@/components/cg";
import type { PurchaseRow } from "@/lib/data";
import * as f from "@/lib/format";
import { coinLabel } from "@/lib/mnav";

type Data = { rows: PurchaseRow[]; prices: Record<string, [string, number][]> };

/** Every reported purchase of a company's main coin: price line, one dot per purchase, running average cost. */
export function PurchaseHistory({ id, coin, livePrice, heading = true }: { id: string; coin: string; livePrice: number | null; heading?: boolean }) {
  const [data, setData] = useState<Data | null | "none">(null);
  // fetched once the chart comes within 400 px of the screen: a page load does not pay for a chart far below it
  const [near, setNear] = useState(false);
  const placeholder = useRef<HTMLParagraphElement>(null);

  useEffect(() => {
    const el = placeholder.current;
    if (near || !el) return;
    const io = new IntersectionObserver((entries) => entries.some((e) => e.isIntersecting) && setNear(true), { rootMargin: "400px" });
    io.observe(el);
    return () => io.disconnect();
  }, [near]);

  useEffect(() => {
    if (!near) return;
    const ctl = new AbortController();
    setData(null);
    fetch(`/api/treasury/${id}`, { signal: ctl.signal })
      .then((r) => (r.ok ? r.json() : "none"))
      .then(setData)
      .catch(() => {});
    return () => ctl.abort();
  }, [id, near]);

  if (data === null)
    return (
      <p ref={placeholder} className="px-3 py-3 text-[12px] text-dim">
        Loading purchases...
      </p>
    );
  const rows = data === "none" ? [] : data.rows.filter((r) => r[1] === coin);
  if (data === "none" || !rows.length) return <p className="px-3 py-3 font-sans text-[12px] text-muted-foreground">CoinGecko lists no {coinLabel(coin)} purchases for this company.</p>;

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
  const pad = { l: 8, r: 8, t: 10, b: 18 };
  // labels are HTML over the SVG, placed in percent, so they stay 12 px however wide the chart is drawn
  const px = (v: number) => `${(v / W) * 100}%`;
  const py = (v: number) => `${(v / H) * 100}%`;
  const t0 = Date.parse(rows[0][0]) - 7 * 86_400_000;
  const t1 = Date.now();
  const ymax = Math.max(...prices.map((p) => p[1]), ...rows.map((r) => r[6] ?? 0), livePrice ?? 0) * 1.08;
  const xs = (t: number) => pad.l + ((t - t0) / (t1 - t0)) * (W - pad.l - pad.r);
  const ys = (y: number) => pad.t + (1 - y / ymax) * (H - pad.t - pad.b);
  const pricePath = prices.map(([d, p], i) => `${i ? "L" : "M"}${xs(Date.parse(d)).toFixed(1)},${ys(p).toFixed(1)}`).join(" ");
  const avgPath = avgLine.map(([t, a], i) => `${i ? `H${xs(t).toFixed(1)}V` : `M${xs(t).toFixed(1)},`}${ys(a).toFixed(1)}`).join(" ") + (avgLine.length ? ` H${xs(t1).toFixed(1)}` : "");
  const dot = (v: number | null) => Math.min(6, Math.max(1.6, 1.2 + Math.log10(Math.max((v ?? 0) / 1e6, 1)) * 1.3));
  const ticks = [0.25, 0.5, 0.75, 1].map((k) => ymax * k);
  const years = [...new Set(rows.map((r) => r[0].slice(0, 4)))].map(Number);
  const yearTicks = Array.from({ length: Math.max(...years) - Math.min(...years) + 2 }, (_, i) => Math.min(...years) + i).filter((y) => Date.UTC(y, 0, 1) > t0 && Date.UTC(y, 0, 1) < t1);
  const vsAvg = avg && livePrice ? livePrice / avg - 1 : null;
  const recent = [...rows].reverse().slice(0, 5);
  const estimated = rows.some((r) => r[7] === "price");
  const fixed = rows.some((r) => r[7] === "fixed");

  return (
    <div className={heading ? "border-t border-border" : ""}>
      {heading && <p className="px-3 pt-2 text-[12px] tracking-[0.14em] text-muted-foreground">EVERY {coinLabel(coin)} PURCHASE</p>}
      <p className="px-3 pt-1 font-sans text-[12px]">
        {buys.length} buy{buys.length === 1 ? "" : "s"}{sells.length ? `, ${sells.length} sell${sells.length === 1 ? "" : "s"}` : ""} since {rows[0][0].slice(0, 4)}. Average cost <span className="text-positive">{f.usd(avg, "detailed")}</span>, now{" "}
        <span className={vsAvg !== null && vsAvg < 0 ? "text-negative" : "text-foreground"}>{f.usd(livePrice, "detailed")}</span>
        {vsAvg !== null && <span className="text-muted-foreground"> ({f.pct(vsAvg, { signed: true, decimals: 0 })})</span>}.
      </p>
      <div className="mx-auto mt-1 w-full max-w-[560px] px-2">
      <div className="relative pb-4">
      <svg viewBox={`0 0 ${W} ${H}`} className="w-full" role="img" aria-label={`${coinLabel(coin)} price, purchases and average cost`}>
        {ticks.map((v) => (
          <g key={v}>
            <line x1={pad.l} x2={W - pad.r} y1={ys(v)} y2={ys(v)} className="stroke-border" />
          </g>
        ))}
        <path d={pricePath} fill="none" className="stroke-muted-foreground" strokeWidth={1} />
        {avgPath && <path d={avgPath} fill="none" className="stroke-positive" strokeWidth={1.2} strokeDasharray="3 2" />}
        {rows.map((r, i) =>
          r[6] === null ? null : (
            <circle key={i} cx={xs(Date.parse(r[0]))} cy={ys(r[6])} r={dot(r[5])} className={r[3] > 0 ? "fill-accent/70 stroke-accent" : "fill-negative/70 stroke-negative"} strokeWidth={0.5}>
              <title>{`${r[0]}: ${r[3] > 0 ? "bought" : "sold"} ${f.num(Math.abs(r[3]), 3)} ${coinLabel(coin)} at ${f.usd(r[6], "detailed")}`}</title>
            </circle>
          ),
        )}
        {livePrice !== null && <circle cx={xs(t1)} cy={ys(livePrice)} r={2.5} className="fill-foreground" />}
      </svg>
      <div aria-hidden="true">
        {ticks.map((v) => (
          <span key={v} className="pointer-events-none absolute font-mono text-[12px] leading-none -translate-y-[calc(100%+2px)] text-muted-foreground" style={{ left: px(pad.l + 2), top: py(ys(v)) }}>
            {f.usd(v)}
          </span>
        ))}
        {yearTicks.map((y) => (
          <span key={y} className="pointer-events-none absolute font-mono text-[12px] leading-none bottom-0 -translate-x-1/2 text-muted-foreground" style={{ left: px(xs(Date.UTC(y, 0, 1))) }}>
            {y}
          </span>
        ))}
      </div>
      </div>
      </div>
      <p className="flex flex-wrap gap-x-3 px-3 pb-1 text-[12px] text-muted-foreground">
        <span>
          <span className="text-accent">&#9679;</span> buy
        </span>
        {sells.length > 0 && (
          <span>
            <span className="text-negative">&#9679;</span> sell
          </span>
        )}
        <span>
          <span className="text-positive">- -</span> average cost
        </span>
        <span>── {coinLabel(coin)} price</span>
      </p>
      <table className="w-full text-[12px]">
        <thead className="sr-only">
          <tr>
            <th>Date</th>
            <th>Change</th>
            <th>Price per coin</th>
            <th>Source</th>
          </tr>
        </thead>
        <tbody>
          {recent.map((r, i) => (
            <tr key={i} className="border-t border-border">
              <td className="px-3 py-1 text-muted-foreground tabular-nums">{r[0]}</td>
              <td className={`px-2 py-1 text-right tabular-nums ${r[3] > 0 ? "text-positive" : "text-negative"}`}>
                {r[3] > 0 ? "+" : "-"}
                {f.num(Math.abs(r[3]), 2)}
              </td>
              <td className="px-2 py-1 text-right tabular-nums">
                {r[6] === null ? null : <span className="text-dim">at </span>}
                {f.usd(r[6], "detailed")}
                {r[7] === "price" ? "*" : r[7] === "fixed" ? <span title={`CoinGecko lists ${f.usd(r[9] ?? null)} for this purchase, over 2x off that day's price, so it is valued at the day's price.`}>†</span> : ""}
              </td>
              <td className="px-3 py-1 text-right">
                {r[8] ? (
                  <a href={r[8]} target="_blank" rel="noopener noreferrer" className="text-link hover:underline">
                    source
                  </a>
                ) : null}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className="border-t border-border px-3 py-1.5 text-[12px] text-dim">
        {estimated ? "* valued at that day's price where CoinGecko gives no USD value. " : ""}
        {fixed ? "† CoinGecko's USD value implies a price over 2x off that day's market, so the day's price is used. " : ""}
        <CgCredit />
      </p>
    </div>
  );
}
