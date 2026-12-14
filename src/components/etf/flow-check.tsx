import Link from "next/link";
import { ExtLink } from "@/components/ui";
import * as f from "@/lib/format";
import { finalAt } from "@/lib/flow-window";

/** One row of data/derived/flow-check.json, written by pipeline/derive-flow-check.ts */
export type Check = {
  day: string;
  ticker: string;
  id: string | null;
  flow_usd: number;
  expected_sol: number;
  txs: { tx: string; time: number; sol: number }[];
  observed_sol: number | null;
  diff: number | null;
  addresses_since: string | null;
  status: "matched" | "no_match" | "waiting" | "not_traced";
  /** end of the window in ms */
  window_end?: number;
  /** when the result is fixed, in ms */
  final_at?: number;
};

export type FlowCheckFile = {
  updated_at: string;
  summary: { checked: number; matched: number; no_match: number; waiting: number; not_traced: number };
  checks: Check[];
};

const th = "sticky top-0 bg-card h-7 px-2 text-left text-[12px] font-medium uppercase tracking-[0.12em] text-muted-foreground whitespace-nowrap";
const thNum = `${th} text-right`;
const td = "px-2 py-1.5 align-middle whitespace-nowrap";
const tdNum = `${td} text-right tabular-nums`;
const tr = "border-t border-border";

const LABEL: Record<Check["status"], { text: string; tone: string }> = {
  matched: { text: "Match", tone: "text-positive" },
  no_match: { text: "No match", tone: "text-negative" },
  waiting: { text: "Waiting", tone: "text-muted-foreground" },
  not_traced: { text: "Not traced", tone: "text-dim" },
};

/** Each reported US flow next to the transfers that carried it, newest first; failures stay in the list. */
export function FlowCheck({ data }: { data: FlowCheckFile }) {
  const s = data.summary;
  // a match counts as made in advance only when every address the fund has now was in the registry before the flow day
  const early = data.checks.filter((c) => c.status === "matched" && c.addresses_since !== null && c.addresses_since < c.day).length;
  // a match is shown at once, but it is final only at final_at; a file written before that field existed falls back to the day
  const at = Date.parse(data.updated_at);
  const open = (c: Check) => (c.final_at ?? finalAt(c.day)) >= at;
  const openMatches = data.checks.filter((c) => c.status === "matched" && open(c)).length;
  const list = [...data.checks].sort((a, b) => b.day.localeCompare(a.day) || Math.abs(b.flow_usd) - Math.abs(a.flow_usd));
  return (
    <div className="flex flex-col">
      <p className="px-3 py-2 text-[12px] text-muted-foreground">
        <span className="font-semibold text-foreground">
          {s.matched} of {s.checked}
        </span>{" "}
        reported flows were found on chain within 2%
        {s.matched ? (early === s.matched ? ", all at addresses committed before the flow day." : `, ${early} of them at addresses committed before the flow day.`) : "."}
        {openMatches ? ` ${openMatches} of the matches ${openMatches === 1 ? "is" : "are"} still inside ${openMatches === 1 ? "its" : "their"} window, so not yet final.` : ""}
        {s.waiting ? ` ${f.count(s.waiting, "flow")} still inside its three business days.` : ""} Each flow, as SoSoValue publishes it for the fund, is turned into SOL at Coingecko&apos;s 4 pm New York close
        and looked for in the fund&apos;s own transfers up to the third business day after it. A result is fixed two days after that window closes, so a transfer that reached our data late still counts, and failures stay listed.{" "}
        <a href="/flow-check.json" className="text-accent hover:underline">Data</a>
      </p>
      <div className="max-h-[420px] overflow-auto">
        <table className="w-full text-[12px]">
          <thead>
            <tr>
              <th className={th}>Flow day</th>
              <th className={th}>Fund</th>
              <th className={thNum} title="Daily net flow as SoSoValue publishes it">Reported</th>
              <th className={thNum}>Expected SOL</th>
              <th className={thNum}>On chain</th>
              <th className={thNum}>Diff</th>
              <th className={th}>Transfers</th>
              <th className={th}>Result</th>
            </tr>
          </thead>
          <tbody>
            {list.map((c) => (
              <tr key={`${c.day}:${c.ticker}`} className={tr}>
                <td className={`${td} text-muted-foreground`}>{f.day(c.day)}</td>
                <td className={td}>
                  {c.id ? (
                    <Link href={`/entity/${c.id}`} className="font-semibold text-accent hover:underline">
                      {c.ticker}
                    </Link>
                  ) : (
                    <span className="font-semibold">{c.ticker}</span>
                  )}
                </td>
                <td className={tdNum}>{f.usd(c.flow_usd)}</td>
                <td className={tdNum}>{f.solChange(c.expected_sol)}</td>
                <td className={tdNum}>{c.observed_sol === null ? "--" : f.solChange(c.observed_sol)}</td>
                <td className={tdNum}>{c.diff === null || c.status === "waiting" ? "--" : f.pct(c.diff, { signed: true, decimals: 2 })}</td>
                <td className={td}>
                  {c.txs.length
                    ? c.txs.map((t, i) => (
                        <span key={t.tx}>
                          {i ? ", " : ""}
                          <ExtLink href={`https://solscan.io/tx/${t.tx}`}>{t.tx.slice(0, 6)}</ExtLink>
                        </span>
                      ))
                    : "--"}
                </td>
                <td className={`${td} font-semibold ${LABEL[c.status].tone}`}>
                  {LABEL[c.status].text}
                  {c.status === "matched" && open(c) ? <span className="font-normal text-dim"> (open)</span> : null}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
