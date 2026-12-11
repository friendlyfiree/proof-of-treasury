import { type FlowRow, read } from "@/lib/data";
import { MATCH_HIGH, MATCH_LOW } from "@/lib/status";

/** One check behind an attribution, with the transaction or account to look at, the filing it matches and any further links. */
export type CasePoint = { text: string; tx?: string; source?: { label: string; url: string }; links?: { label: string; url: string }[] };
/** Why a holder's addresses are attributed to it: the analyst's research in short (data/registry/cases.json). */
export type HolderCase = { summary: string; points: CasePoint[] };

export function holderCase(id: string): HolderCase | null {
  return read<{ cases: Record<string, HolderCase> }>("registry/cases.json")?.cases[id] ?? null;
}

/** An issuer figure older than this is not used to re-test a day's on-chain read. */
const MAX_LAG_DAYS = 7;
const DAY = 86_400_000;

export type DailyTest = { days: number; matched: number; since: string };

/** Each day with an on-chain read, held against the issuer's latest figure on or before that day. */
export function dailyTest(rows: FlowRow[]): DailyTest | null {
  let last: { day: string; sol: number } | null = null;
  let days = 0;
  let matched = 0;
  let since: string | null = null;
  for (const r of [...rows].reverse()) {
    if (r.disclosed_sol) last = { day: r.day, sol: r.disclosed_sol };
    if (r.onchain_sol === null || !last || Date.parse(r.day) - Date.parse(last.day) > MAX_LAG_DAYS * DAY) continue;
    const ratio = r.onchain_sol / last.sol;
    days++;
    if (ratio >= MATCH_LOW && ratio <= MATCH_HIGH) matched++;
    since ??= r.day;
  }
  return days && since ? { days, matched, since } : null;
}
