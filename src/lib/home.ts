import "server-only";
import { flowsData, insights, onchainEntity, onchainMeta, read, rows, weeklyReport } from "./data";
import { validatorLabel } from "./feed-data";
import * as f from "./format";

// The home page's figures, each computed from the committed data: the SOL fund receipt, the headline,
// three sentences about the last seven days, and the daily net flows.

export const VERIFIED_AT = 0.98;

export type EtfLine = { id: string; ticker: string; issuer: string; reported: number | null; onchain: number | null; coverage: number | null };
export type EtfReceiptData = {
  lines: EtfLine[];
  reported: number;
  found: number;
  verified: number;
  slot: number | null;
  at: string | null;
};

/** Every SOL ETF and ETP with a reported figure: verified funds first, then partly verified, then not yet attributed, each by size. */
export function etfReceipt(): EtfReceiptData {
  const rank = (l: EtfLine) => (l.coverage === null ? 2 : l.coverage >= VERIFIED_AT ? 0 : 1);
  const lines: EtfLine[] = rows()
    .filter((r) => r.kind === "etf" && r.disclosed)
    .map((r) => ({ id: r.id, ticker: r.ticker ?? r.name, issuer: r.issuer ?? "", reported: r.disclosed!.sol, onchain: r.onchain_sol, coverage: r.coverage }))
    .sort((a, b) => rank(a) - rank(b) || (b.reported ?? 0) - (a.reported ?? 0));
  const meta = onchainMeta();
  return {
    lines,
    reported: lines.reduce((a, l) => a + (l.reported ?? 0), 0),
    found: lines.reduce((a, l) => a + (l.onchain ?? 0), 0),
    verified: lines.filter((l) => (l.coverage ?? 0) >= VERIFIED_AT).length,
    slot: meta?.slot ?? null,
    at: meta?.fetched_at ?? null,
  };
}

/** The strongest true sentence the receipt supports, split into its figure and the rest. "Every" only when every fund is verified. */
export function headline(r: EtfReceiptData): [string, string] {
  const n = r.lines.length;
  if (r.verified === n) return ["Every", "SOL ETF and ETP we track holds what it reports, at addresses anyone can check on Solana."];
  return [`${r.verified} of ${n}`, "SOL ETFs and ETPs hold what they report, at addresses anyone can check on Solana."];
}

/** What a fund or company is: its reported holdings, or what we found when it reports none. Flows are shown as a share of this. */
export function fundSize(registryId: string): number | null {
  const r = rows().find((x) => x.registry_id === registryId);
  return r?.disclosed?.sol ?? onchainEntity(registryId)?.total_sol ?? null;
}

export type Finding = { text: string; href: string; source?: string };

type FlowFileEvent = { sig: string; time: number; fund: string; type: "IN" | "OUT" | "STAKE" | "UNSTAKE"; sol: number; validator?: string };

/** Three sentences about the last seven days: the largest fund flow against its size, the largest reported company trade, the largest stake move. */
export function thisWeek(): Finding[] {
  const out: Finding[] = [];
  const file = read<{ fetched_at: string; events: FlowFileEvent[] }>("onchain/flows.json");
  const byRegistry = new Map(rows().filter((r) => r.registry_id).map((r) => [r.registry_id!, r]));
  const name = (id: string) => {
    const r = byRegistry.get(id);
    return r ? `${r.issuer ? `${r.issuer} ` : ""}${r.ticker ?? r.name}` : id;
  };
  const href = (id: string) => (byRegistry.get(id) ? `/entity/${byRegistry.get(id)!.id}` : "/etfs");

  if (file) {
    const since = Date.parse(file.fetched_at) - 7 * 86_400_000;
    const week = file.events.filter((e) => e.time >= since);
    const net = new Map<string, number>();
    for (const e of week) if (e.type === "IN" || e.type === "OUT") net.set(e.fund, (net.get(e.fund) ?? 0) + (e.type === "IN" ? e.sol : -e.sol));
    const top = [...net.entries()]
      .map(([id, n]) => ({ id, n, size: fundSize(id) }))
      .filter((x) => x.size && Math.abs(x.n) >= 1)
      .sort((a, b) => Math.abs(b.n) / b.size! - Math.abs(a.n) / a.size!)[0];
    if (top) {
      out.push({
        text: `${name(top.id)}: ${f.solInt(Math.abs(top.n))} SOL net ${top.n < 0 ? "out" : "in"} over 7 days, ${f.pct(Math.abs(top.n) / top.size!)} of the fund.`,
        href: href(top.id),
      });
    }
  }

  const buy = weeklyReport().purchases.sort((a, b) => Math.abs(b.sol) - Math.abs(a.sol))[0];
  if (buy) {
    out.push({
      text: `${buy.name} reported ${buy.sol > 0 ? "buying" : "selling"} ${f.solInt(Math.abs(buy.sol))} SOL on ${f.dayShort(buy.day)}${buy.usd ? `, about ${f.usd(Math.abs(buy.usd))}` : ""}.`,
      href: `/entity/${buy.id}`,
      source: buy.source_url,
    });
  }

  if (file) {
    const since = Date.parse(file.fetched_at) - 7 * 86_400_000;
    const stake = file.events.filter((e) => e.time >= since && (e.type === "STAKE" || e.type === "UNSTAKE")).sort((a, b) => b.sol - a.sol)[0];
    if (stake) {
      const v = stake.validator ? insights().validators.find((x) => x.vote === stake.validator) : undefined;
      const who = v ? validatorLabel(v) : stake.validator ? `validator ${f.shortAddress(stake.validator)}` : null;
      out.push({
        text: `${name(stake.fund)} ${stake.type === "STAKE" ? "staked" : "unstaked"} ${f.solInt(stake.sol)} SOL${who ? ` ${stake.type === "STAKE" ? "with" : "from"} ${who}` : ""} on ${f.dayShort(new Date(stake.time).toISOString())}.`,
        href: href(stake.fund),
      });
    }
  }

  // when the week was quiet, the largest gap still open
  if (out.length < 3) {
    const gap = rows()
      .filter((r) => r.kind === "etf" && r.disclosed && r.coverage !== null && r.coverage < VERIFIED_AT)
      .sort((a, b) => b.disclosed!.sol - (b.onchain_sol ?? 0) - (a.disclosed!.sol - (a.onchain_sol ?? 0)))[0];
    if (gap) {
      out.push({
        text: `${gap.issuer ?? gap.name} reports ${f.sol(gap.disclosed!.sol)} SOL for ${gap.ticker}. ${f.sol(gap.onchain_sol)} SOL is attributed so far (${f.pct(gap.coverage)}); the rest is not yet attributed.`,
        href: `/entity/${gap.id}`,
      });
    }
  }
  return out.slice(0, 3);
}

export type DayFlow = { day: string; net: number; inflow: number; outflow: number; funds: { ticker: string; net: number }[] };

/** Net SOL into and out of fund wallets per UTC day, with each fund's part. Stake moves stay inside a fund and are not counted. */
export function dailyFlows(days = 30): { days: DayFlow[]; fetched_at: string } | null {
  const file = read<{ fetched_at: string; events: FlowFileEvent[] }>("onchain/flows.json");
  const fl = flowsData(0);
  if (!file || !fl) return null;
  const ticker = new Map(fl.funds.map((x) => [x.id, x.ticker]));
  const end = file.fetched_at.slice(0, 10);
  const list: DayFlow[] = [];
  const idx = new Map<string, DayFlow>();
  for (let i = days - 1; i >= 0; i--) {
    const d = new Date(Date.parse(`${end}T00:00:00Z`) - i * 86_400_000).toISOString().slice(0, 10);
    const row = { day: d, net: 0, inflow: 0, outflow: 0, funds: [] as DayFlow["funds"] };
    list.push(row);
    idx.set(d, row);
  }
  const parts = new Map<string, Map<string, number>>();
  for (const e of file.events) {
    if (e.type !== "IN" && e.type !== "OUT") continue;
    const d = new Date(e.time).toISOString().slice(0, 10);
    const row = idx.get(d);
    if (!row) continue;
    const n = e.type === "IN" ? e.sol : -e.sol;
    row.net += n;
    if (n > 0) row.inflow += n;
    else row.outflow -= n;
    const m = parts.get(d) ?? new Map<string, number>();
    m.set(e.fund, (m.get(e.fund) ?? 0) + n);
    parts.set(d, m);
  }
  for (const row of list) {
    row.funds = [...(parts.get(row.day)?.entries() ?? [])]
      .map(([id, net]) => ({ ticker: ticker.get(id) ?? id, net }))
      .filter((x) => Math.abs(x.net) >= 1)
      .sort((a, b) => Math.abs(b.net) - Math.abs(a.net));
  }
  return { days: list, fetched_at: file.fetched_at };
}

export type FundFlowRow = { id: string; page: string | null; ticker: string; name: string; size: number | null; totals: Record<"1" | "7" | "30", { in: number; out: number; staked: number; unstaked: number; last: number | null }> };

/** Net flows by fund for 24 hours, 7 and 30 days, with what the fund holds on-chain to show each flow as a share of it. */
export function fundFlows(): { rows: FundFlowRow[]; fetched_at: string } | null {
  const fl = flowsData(0);
  if (!fl) return null;
  const list = fl.funds.map((fund, i) => ({
    id: fund.id,
    page: fund.page,
    ticker: fund.ticker,
    name: fund.name,
    size: fundSize(fund.id),
    totals: Object.fromEntries((["1", "7", "30"] as const).map((d) => {
      const t = fl.totals[d][i];
      return [d, { in: t.in, out: t.out, staked: t.staked, unstaked: t.unstaked, last: t.last }];
    })) as FundFlowRow["totals"],
  }));
  return { rows: list, fetched_at: fl.fetched_at };
}
