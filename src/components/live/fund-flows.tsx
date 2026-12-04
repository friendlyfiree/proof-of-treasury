"use client";

import Link from "next/link";
import { useState } from "react";
import * as f from "@/lib/format";
import type { FundFlowRow } from "@/lib/home";

const RANGES = [
  { d: "1", label: "24H" },
  { d: "7", label: "7D" },
  { d: "30", label: "30D" },
] as const;

const th = "h-8 px-3 text-left text-xs font-medium text-muted-foreground whitespace-nowrap";
const thNum = `${th} text-right`;
const td = "px-3 py-2 whitespace-nowrap";
const tdNum = `${td} text-right tabular-nums`;
const tone = (n: number) => (n > 0 ? "text-positive" : n < 0 ? "text-negative" : "text-dim");
const amount = (n: number) => (n ? f.solInt(n) : "--");

/** Net flows by fund over 24 hours, 7 or 30 days, as SOL and as a share of what the fund reports. Cards on small screens. */
export function FundFlows({ rows, fetchedAt }: { rows: FundFlowRow[]; fetchedAt: string }) {
  const [range, setRange] = useState<(typeof RANGES)[number]["d"]>("7");
  const now = Date.parse(fetchedAt);
  const list = rows
    .map((r) => {
      const t = r.totals[range];
      const net = t.in - t.out;
      return { r, t, net, share: r.size ? net / r.size : null };
    })
    .filter((x) => x.t.in || x.t.out || x.t.staked || x.t.unstaked)
    .sort((a, b) => Math.abs(b.share ?? 0) - Math.abs(a.share ?? 0) || Math.abs(b.net) - Math.abs(a.net));
  const label = RANGES.find((r) => r.d === range)!.label;

  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-3 py-3">
        <p className="text-xs text-muted-foreground">Sorted by net flow as a share of what the fund reports. Moves between a fund&apos;s own wallets and stake accounts are not counted.</p>
        <div className="flex border border-border-strong" role="group" aria-label="Period">
          {RANGES.map((r) => (
            <button
              key={r.d}
              type="button"
              aria-pressed={range === r.d}
              onClick={() => setRange(r.d)}
              className={`h-8 min-w-12 px-3 text-xs tabular-nums transition-colors duration-150 ${range === r.d ? "bg-foreground text-background" : "text-muted-foreground hover:text-foreground"}`}
            >
              {r.label}
            </button>
          ))}
        </div>
      </div>

      {list.length === 0 ? <p className="py-6 text-sm text-muted-foreground">No fund moved SOL in or out in the last {label}.</p> : null}

      {/* cards on small screens */}
      <ul className="divide-y divide-border border-y border-border sm:hidden">
        {list.map(({ r, t, net, share }) => (
          <li key={r.id} className="py-2.5">
            <div className="flex items-baseline justify-between gap-3">
              <span className="min-w-0 truncate">
                <span className="font-semibold">{r.ticker}</span> <span className="text-muted-foreground">{r.name}</span>
              </span>
              <span className={`shrink-0 tabular-nums ${tone(net)}`}>{f.signed(net, f.solInt)}</span>
            </div>
            <div className="mt-0.5 flex justify-between gap-3 text-xs text-muted-foreground tabular-nums">
              <span>
                in {amount(t.in)} · out {amount(t.out)}
              </span>
              <span>{share === null ? "--" : `${f.pct(share, { signed: true, decimals: 2 })} of fund`}</span>
            </div>
          </li>
        ))}
      </ul>

      <div className="hidden overflow-x-auto sm:block">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-border">
              <th className={th}>Fund</th>
              <th className={thNum}>In</th>
              <th className={thNum}>Out</th>
              <th className={thNum}>Net, SOL</th>
              <th className={thNum}>% of fund</th>
              <th className={`${thNum} hidden lg:table-cell`}>Staked</th>
              <th className={`${thNum} hidden lg:table-cell`}>Unstaked</th>
              <th className={thNum}>Last move</th>
            </tr>
          </thead>
          <tbody>
            {list.map(({ r, t, net, share }) => (
              <tr key={r.id} className="border-b border-border hover:bg-muted/50">
                <td className={td}>
                  {r.page ? (
                    <Link href={`/entity/${r.page}`} className="group flex items-baseline gap-2.5">
                      <span className="w-16 font-semibold group-hover:underline">{r.ticker}</span>
                      <span className="max-w-[220px] truncate text-muted-foreground">{r.name}</span>
                    </Link>
                  ) : (
                    <span className="font-semibold">{r.ticker}</span>
                  )}
                </td>
                <td className={`${tdNum} ${t.in ? "" : "text-dim"}`}>{amount(t.in)}</td>
                <td className={`${tdNum} ${t.out ? "" : "text-dim"}`}>{amount(t.out)}</td>
                <td className={`${tdNum} ${tone(net)}`}>{net ? f.signed(net, f.solInt) : "--"}</td>
                <td className={`${tdNum} ${tone(net)}`}>{share === null || !net ? "--" : f.pct(share, { signed: true, decimals: 2 })}</td>
                <td className={`${tdNum} hidden lg:table-cell ${t.staked ? "" : "text-dim"}`}>{amount(t.staked)}</td>
                <td className={`${tdNum} hidden lg:table-cell ${t.unstaked ? "" : "text-dim"}`}>{amount(t.unstaked)}</td>
                <td className={`${tdNum} text-muted-foreground`}>{t.last ? f.ago(now - t.last) : "--"}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
