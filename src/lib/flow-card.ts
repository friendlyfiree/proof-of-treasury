import "server-only";
import { LISTED_IN } from "@/lib/brands";
import { onchainEntity, read, rows } from "@/lib/data";
import { shortAddress, shortName } from "@/lib/format";
import { flagLogo, rowLogo } from "@/lib/logos";
import { shareQuote } from "@/lib/market";
import type { ShareQuote } from "@/lib/quote";
import { atLeast } from "@/lib/status";

// The flow card: the SOL that went into and out of the SOL ETFs whose addresses hold 98% or more of what they report, or
// held it on the date of the fund's last figure, over 24 hours, 7 days and 30 days. Read on Solana
// (data/onchain/flows.json): every transaction that touches a fund's addresses is netted for that fund, so moves between
// its own wallets and stake accounts cancel out, and staking (delegating, deactivating) is not a flow. Each move is valued
// at Coingecko's SOL price of its hour, and the moves that Coingecko's on-chain wallet transfers also report are compared
// SOL for SOL.

export const FLOW_WINDOWS = ["24h", "7d", "30d"] as const;
export type FlowWindow = (typeof FLOW_WINDOWS)[number];
export const WINDOW_LABEL: Record<FlowWindow, string> = { "24h": "24H", "7d": "7D", "30d": "30D" };
const HOUR = 3_600_000;
const DAY = 24 * HOUR;
const SPAN: Record<FlowWindow, number> = { "24h": DAY, "7d": 7 * DAY, "30d": 30 * DAY };
/** one bar of the card's chart: an hour over 24 hours, a day over 7 and 30 days */
const STEP: Record<FlowWindow, number> = { "24h": HOUR, "7d": DAY, "30d": DAY };
/** points of the price line over the bars: one an hour, every 6 hours, every 12 hours */
const PRICE_POINTS: Record<FlowWindow, number> = { "24h": 24, "7d": 28, "30d": 60 };
const NATIVE = "11111111111111111111111111111111";

/** one move of a fund: its transaction, time (ms), SOL (+ in, - out) and the other side's name when we have one */
export type FlowMove = { sig: string; t: number; sol: number; cp: string | null };
export type Flow = { in: number; out: number; net: number; usd: number; moves: number; top: FlowMove[] };
export type FlowCardFund = {
  id: string;
  href: string;
  ticker: string;
  issuer: string;
  logo: string | null;
  flag: { code: string; file: string } | null;
  /** SOL at its addresses, and that over what it reports */
  sol: number;
  coverage: number;
  quote: ShareQuote | null;
  w: Record<FlowWindow, Flow>;
};
export type FlowTotal = Flow & {
  in_usd: number;
  out_usd: number;
  from: string;
  to: string;
  /** SOL in and out in every bar of the chart, oldest first */
  ins: number[];
  outs: number[];
  /** Coingecko's SOL price over the window, evenly spaced */
  prices: number[];
  /** moves Coingecko's on-chain wallet transfers also report, and how many of them show the same SOL */
  cg_seen: number;
  cg_same: number;
};
export type FlowCardData = {
  read_at: string;
  checked: number;
  funds: FlowCardFund[];
  total: Record<FlowWindow, FlowTotal>;
};

type Ev = { sig: string; time: number; fund: string; type: string; sol: number; counterparty?: string; counterparty_label?: string; counterparty_fund?: string };
/** the largest moves of a fund in a window, shown when its row opens */
const TOP = 5;
type CgT = { hash: string; time: number; direction: "in" | "out"; token: string; amount: number; counterparty: string; entity: string };

/** USD price at a time (ms): the last hourly Coingecko point at or before it. */
function priceAt(series: [number, number][], ms: number): number | null {
  const t = ms / 1000;
  if (!series.length || t < series[0][0] - 3600) return null;
  let lo = 0;
  let hi = series.length - 1;
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1;
    if (series[mid][0] <= t) lo = mid;
    else hi = mid - 1;
  }
  return series[lo][1];
}

let cache: FlowCardData | null | undefined;

export function flowCard(): FlowCardData | null {
  if (cache !== undefined) return cache;
  const file = read<{ fetched_at: string; events: Ev[] }>("onchain/flows.json");
  if (!file) return (cache = null);
  const hourly = read<{ prices: Record<string, [number, number][]> }>("coingecko/hourly.json")?.prices?.solana ?? [];
  const cg = read<{ transfers: CgT[] }>("coingecko/transfers.json")?.transfers ?? [];
  const now = Date.parse(file.fetched_at);
  const etfs = rows().filter((r) => r.kind === "etf" && r.registry_id && r.onchain_sol !== null && r.disclosed);
  const traced = etfs.filter((r) => atLeast(r.coverage) || r.left_since).sort((a, b) => b.onchain_sol! - a.onchain_sol!);

  // every address a fund holds today: a move to one of them, attributed after the move was read, is a move inside the fund
  const own = new Map(
    traced.map((r) => {
      const e = onchainEntity(r.registry_id!);
      return [r.registry_id!, new Set([...(e?.wallets ?? []).map((w) => w.address), ...(e?.stake_accounts ?? []).map((s) => s.address)])];
    }),
  );
  const events = file.events.filter((e) => (e.type === "IN" || e.type === "OUT") && own.has(e.fund) && !(e.counterparty && own.get(e.fund)!.has(e.counterparty)));

  // Coingecko's reading of the same transactions: SOL in minus SOL out of the fund's wallets, moves between its own addresses left out
  const cgNet = new Map<string, number>();
  for (const t of cg) {
    if (t.token !== NATIVE || !own.has(t.entity) || own.get(t.entity)!.has(t.counterparty)) continue;
    const k = `${t.entity}:${t.hash}`;
    cgNet.set(k, (cgNet.get(k) ?? 0) + (t.direction === "in" ? t.amount : -t.amount));
  }

  const empty = (): Flow => ({ in: 0, out: 0, net: 0, usd: 0, moves: 0, top: [] });
  const tickerOf = new Map(etfs.map((r) => [r.registry_id!, r.ticker ?? r.name]));
  const cpOf = (e: Ev) => e.counterparty_label ?? (e.counterparty_fund ? (tickerOf.get(e.counterparty_fund) ?? null) : null) ?? (e.counterparty ? shortAddress(e.counterparty) : null);
  const funds: FlowCardFund[] = traced.map((r) => {
    const code = LISTED_IN[r.registry_id!];
    const flag = code ? flagLogo(code) : null;
    return {
      id: r.registry_id!,
      href: `/entity/${r.id}`,
      ticker: r.ticker ?? r.name,
      issuer: shortName(r.name, "etf"),
      logo: rowLogo(r),
      flag: code && flag ? { code, file: flag } : null,
      sol: r.onchain_sol!,
      coverage: r.coverage!,
      quote: shareQuote(r.ticker),
      w: { "24h": empty(), "7d": empty(), "30d": empty() },
    };
  });
  const at = new Map(funds.map((x, i) => [x.id, i]));

  const total = {} as Record<FlowWindow, FlowTotal>;
  for (const win of FLOW_WINDOWS) {
    const from = now - SPAN[win];
    const n = Math.round(SPAN[win] / STEP[win]);
    const t: FlowTotal = { ...empty(), in_usd: 0, out_usd: 0, from: new Date(from).toISOString(), to: file.fetched_at, ins: Array(n).fill(0), outs: Array(n).fill(0), prices: [], cg_seen: 0, cg_same: 0 };
    for (const e of events) {
      if (e.time <= from || e.time > now) continue;
      const x = funds[at.get(e.fund)!].w[win];
      const signed = e.type === "IN" ? e.sol : -e.sol;
      const usd = (priceAt(hourly, e.time) ?? 0) * e.sol;
      x.moves++;
      x.net += signed;
      x.top.push({ sig: e.sig, t: e.time, sol: Math.round(signed * 100) / 100, cp: cpOf(e) });
      x.usd += e.type === "IN" ? usd : -usd;
      if (e.type === "IN") (x.in += e.sol), (t.in_usd += usd);
      else (x.out += e.sol), (t.out_usd += usd);
      const bar = Math.min(n - 1, Math.floor((e.time - from) / STEP[win]));
      (e.type === "IN" ? t.ins : t.outs)[bar] += e.sol;
      const c = cgNet.get(`${e.fund}:${e.sig}`);
      if (c !== undefined) {
        t.cg_seen++;
        if (Math.abs(Math.abs(c) - e.sol) <= 0.01) t.cg_same++;
      }
    }
    t.ins = t.ins.map(Math.round);
    t.outs = t.outs.map(Math.round);
    t.prices = Array.from({ length: PRICE_POINTS[win] + 1 }, (_, i) => priceAt(hourly, from + (i * SPAN[win]) / PRICE_POINTS[win]))
      .filter((p) => p !== null)
      .map((p) => Math.round(p * 100) / 100);
    for (const x of funds) {
      const y = x.w[win];
      y.top = y.top.sort((a, b) => Math.abs(b.sol) - Math.abs(a.sol)).slice(0, TOP);
      t.in += y.in;
      t.out += y.out;
      t.net += y.net;
      t.usd += y.usd;
      t.moves += y.moves;
    }
    total[win] = t;
  }

  return (cache = { read_at: file.fetched_at, checked: etfs.length, funds, total });
}
