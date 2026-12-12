"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { Logo } from "@/components/logo";
import { Ago } from "@/components/terminal/ago";
import { Panel } from "@/components/terminal/panel";
import { type PanelTab, TabbedPanel } from "@/components/terminal/tabbed-panel";
import type { FlowKind, FlowsData } from "@/lib/data";
import * as f from "@/lib/format";
import { FlowReplay } from "./flow-replay";

const RANGES = [
  { d: "1", label: "24H", loop: 20_000 },
  { d: "7", label: "7D", loop: 45_000 },
  { d: "30", label: "30D", loop: 60_000 },
] as const;

const KIND: Record<FlowKind, string> = {
  IN: "border-positive/40 bg-verified-bg text-positive",
  OUT: "border-negative/40 bg-negative/10 text-negative",
  STAKE: "border-accent/40 bg-accent-soft text-accent",
  UNSTAKE: "border-border-strong bg-none-bg text-muted-foreground",
};

const th = "h-7 px-3 text-left text-[12px] font-medium uppercase tracking-[0.12em] text-muted-foreground whitespace-nowrap";
const thNum = `${th} text-right`;
const td = "px-3 py-1.5 whitespace-nowrap";
const tdNum = `${td} text-right tabular-nums`;
const chip = "h-6 border px-2.5 text-[12px] font-semibold tracking-wider";

/**
 * The replay of real fund transactions, and beside it one box of per-fund tables: net flows for the replay's window, the
 * tables the page adds (staking income, control) and the latest transactions.
 */
export function FlowsView({ data, extra = [] }: { data: FlowsData; extra?: PanelTab[] }) {
  const [range, setRange] = useState<(typeof RANGES)[number]>(RANGES[1]);
  const [playing, setPlaying] = useState(true);
  const to = Date.parse(data.fetched_at);
  const from = to - Number(range.d) * 86_400_000;
  const totals = data.totals[range.d];

  const sum = useMemo(() => totals.reduce((a, t) => ({ in: a.in + t.in, out: a.out + t.out, staked: a.staked + t.staked, count: a.count + t.count }), { in: 0, out: 0, staked: 0, count: 0 }), [totals]);
  const table = useMemo(
    () =>
      data.funds
        .map((fund, i) => ({ fund, t: totals[i] }))
        .filter((x) => x.t.count > 0 || x.t.last)
        .sort((a, b) => Math.abs(b.t.in - b.t.out) - Math.abs(a.t.in - a.t.out) || b.t.count - a.t.count),
    [data.funds, totals],
  );
  const netTable = <NetTable table={table} range={range.label} />;
  const tape = <Tape data={data} />;

  return (
    <div className="grid grid-cols-1 gap-3 xl:grid-cols-12">
      <Panel
        code="FLOW"
        title="Fund flows on Solana"
        meta={`Real transactions, updated ${f.day(data.fetched_at)}`}
        source={["rpc-signatures", "rpc-transaction", "registry"]}
        className="xl:col-span-6"
        i={2}
      >
        <div className="flex flex-wrap items-center gap-x-6 gap-y-2 border-b border-border px-3 py-2">
          <p className="font-sans text-[13px] text-muted-foreground">Each flow is the SOL itself moving, with its transaction. A US fund books a creation or redemption on its trade date; the SOL follows one or two business days later.</p>
          <div className="ml-auto flex items-center gap-1.5">
            {RANGES.map((r) => (
              <button
                key={r.d}
                type="button"
                onClick={() => setRange(r)}
                className={`${chip} ${range.d === r.d ? "border-accent bg-accent text-accent-foreground" : "border-border-strong text-muted-foreground hover:text-foreground"}`}
              >
                {r.label}
              </button>
            ))}
            <button type="button" onClick={() => setPlaying((p) => !p)} className={`${chip} ml-2 border-border-strong text-foreground hover:border-accent`}>
              {playing ? "PAUSE" : "PLAY"}
            </button>
          </div>
        </div>
        <div className="grid grid-cols-2 divide-border border-b border-border sm:grid-cols-4 sm:divide-x">
          {[
            { l: `In, ${range.label}`, v: f.sol(sum.in), cls: "text-positive" },
            { l: `Out, ${range.label}`, v: f.sol(sum.out), cls: "text-negative" },
            { l: "Net", v: `${sum.in - sum.out >= 0 ? "+" : "-"}${f.sol(Math.abs(sum.in - sum.out))}`, cls: sum.in - sum.out >= 0 ? "text-positive" : "text-negative" },
            { l: "Newly staked", v: f.sol(sum.staked), cls: "text-accent" },
          ].map((k) => (
            <div key={k.l} className="px-3 py-2">
              <p className="text-[12px] uppercase tracking-[0.14em] text-muted-foreground">{k.l}</p>
              <p className={`mt-0.5 text-[18px] leading-snug tabular-nums ${k.cls}`}>
                {k.v} <span className="text-[12px] text-dim">SOL</span>
              </p>
            </div>
          ))}
        </div>
        <FlowReplay funds={data.funds} events={data.events} from={from} to={to} loopMs={range.loop} playing={playing} />
        <p className="border-t border-border px-3 py-2 font-sans text-[12px] text-dim">
          A time-lapse of real transactions, each dot one transaction sized by SOL. OUT means SOL left the fund&apos;s attributed wallets: a redemption, or a move to a wallet not yet attributed. Moves between a fund&apos;s own wallets and stake accounts are not counted.
        </p>
      </Panel>

      <TabbedPanel
        label="Per fund"
        className="xl:col-span-6"
        i={3}
        tabs={[
          {
            id: "net",
            code: "NET",
            label: `Net flows ${range.label}`,
            title: `Net flows by fund, ${range.label}`,
            meta: "SOL, the replay's window",
            source: ["rpc-signatures", "rpc-transaction", "registry"],
            body: netTable,
          },
          ...extra,
          {
            id: "tape",
            code: "TAPE",
            label: "Transactions",
            title: "Latest fund transactions",
            meta: "Open any line on Solscan",
            source: ["rpc-signatures", "rpc-transaction"],
            body: tape,
          },
        ]}
      />
    </div>
  );
}

const KEEP = "xl:max-h-[520px] xl:overflow-y-auto";

function NetTable({ table, range }: { table: { fund: FlowsData["funds"][number]; t: FlowsData["totals"]["7"][number] }[]; range: string }) {
  return (
        <div className={`overflow-x-auto ${KEEP}`}>
          <table className="w-full text-[12px]">
            <caption className="sr-only">Net flows by fund, {range}, in SOL</caption>
            <thead className="xl:sticky xl:top-0 xl:z-[1] xl:bg-card">
              <tr>
                <th className={th}>Fund</th>
                <th className={thNum}>In</th>
                <th className={thNum}>Out</th>
                <th className={thNum}>Net</th>
                <th className={thNum}>Staked</th>
                <th className={thNum}>Unstaked</th>
                <th className={thNum}>Last move</th>
              </tr>
            </thead>
            <tbody>
              {table.map(({ fund, t }) => {
                const n = t.in - t.out;
                return (
                  <tr key={fund.id} className="border-t border-border hover:bg-muted/60">
                    <td className={td}>
                      {fund.page ? (
                        <Link href={`/entity/${fund.page}`} className="group flex items-center gap-2" title={fund.name}>
                          <Logo src={fund.logo} name={fund.name} size={16} />
                          <span className="w-14 shrink-0 font-semibold text-accent">{fund.ticker}</span>
                          <span className="max-w-[110px] truncate text-muted-foreground group-hover:text-foreground">{fund.short}</span>
                        </Link>
                      ) : (
                        <span className="flex items-center gap-2" title={fund.name}>
                          <Logo src={fund.logo} name={fund.name} size={16} />
                          <span className="font-semibold text-accent">{fund.ticker}</span>
                        </span>
                      )}
                    </td>
                    <td className={`${tdNum} ${t.in ? "text-positive" : "text-dim"}`}>{t.in ? f.sol(t.in) : "--"}</td>
                    <td className={`${tdNum} ${t.out ? "text-negative" : "text-dim"}`}>{t.out ? f.sol(t.out) : "--"}</td>
                    <td className={`${tdNum} ${n > 0 ? "text-positive" : n < 0 ? "text-negative" : "text-dim"}`}>{n ? `${n > 0 ? "+" : "-"}${f.sol(Math.abs(n))}` : "--"}</td>
                    <td className={tdNum}>{t.staked ? f.sol(t.staked) : <span className="text-dim">--</span>}</td>
                    <td className={tdNum}>{t.unstaked ? f.sol(t.unstaked) : <span className="text-dim">--</span>}</td>
                    <td className={`${tdNum} text-muted-foreground`}>{t.last ? <Ago t={t.last} /> : "--"}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
  );
}

function Tape({ data }: { data: FlowsData }) {
  return (
        <ul className={`max-h-[520px] overflow-auto ${KEEP}`}>
          {data.events.slice(0, 40).map((e) => (
            <li key={`${e.sig}-${e.f}-${e.k}`} className="border-t border-border first:border-t-0 hover:bg-muted/60">
              <a href={`https://solscan.io/tx/${e.sig}`} target="_blank" rel="noopener noreferrer" className="flex items-baseline gap-2.5 px-3 py-1.5 text-[12px]">
                <Ago t={e.t} className="w-14 shrink-0 text-[12px] text-dim tabular-nums" />
                <span className={`w-[62px] shrink-0 border px-1 text-center text-[12px] font-semibold tracking-wider ${KIND[e.k]}`}>{e.k}</span>
                <span className="flex w-[84px] shrink-0 items-center gap-1.5 font-semibold text-accent" title={data.funds[e.f].name}>
                  <Logo src={data.funds[e.f].logo} name={data.funds[e.f].name} size={14} />
                  {data.funds[e.f].ticker}
                </span>
                <span className="ml-auto shrink-0 tabular-nums">{f.sol(e.s, "detailed")}</span>
                <span className="hidden w-28 shrink-0 truncate text-right text-muted-foreground sm:inline">{e.c ?? ""}</span>
              </a>
            </li>
          ))}
        </ul>
  );
}
