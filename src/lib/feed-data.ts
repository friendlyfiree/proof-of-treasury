import "server-only";
import { chainRows, insights, onchainEntity, read, rows, type ValidatorInsight } from "./data";
import { type FeedCtx, type FeedEvent, type FeedHolder, familyOf } from "./feed";
import * as f from "./format";
import { logoOf } from "./logos";
import type { Chain, Transfer, TransferEntity } from "./transfers";

// Builds the live feed's first render from the daily files: Solana fund events with their counterparty
// and validator (data/onchain/flows.json), other chains from data/onchain/transfers.json, each valued at
// the Coingecko price of its hour (data/coingecko/hourly.json).

type FlowFileEvent = { sig: string; time: number; fund: string; type: FeedEvent["type"]; sol: number; counterparty?: string; counterparty_label?: string; counterparty_kind?: string; counterparty_fund?: string; validator?: string };

/** What a validator is called on the site: its own on-chain name, a sourced label, or what we know about it. */
export function validatorLabel(v: ValidatorInsight): string {
  if (v.name) return v.name;
  const top = [...v.entities].sort((a, b) => b.sol - a.sol)[0];
  const share = top && v.validator_stake_sol ? top.sol / v.validator_stake_sol : 0;
  // stake delegated this epoch counts for the fund before it counts for the validator: the share stops at 100%
  if (top && share >= 0.5) return `${top.name}'s dedicated validator (${Math.min(100, Math.floor(share * 100))}% of its stake)`;
  return `validator ${f.shortAddress(v.vote)}`;
}

/** where a holder without its own page is listed */
const PANEL = { etf: "/etfs#chains", treasury_company: "/treasuries#chains-companies", government: "/treasuries#chains-governments" } as const;

const STABLE = new Set(["tether", "usd-coin"]);

/** USD price of a coin at a time (ms): the last hourly point at or before it. */
function priceAt(series: [number, number][] | undefined, ms: number): number | null {
  if (!series?.length) return null;
  const t = ms / 1000;
  let lo = 0;
  let hi = series.length - 1;
  if (t < series[0][0] - 3600) return null;
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1;
    if (series[mid][0] <= t) lo = mid;
    else hi = mid - 1;
  }
  return series[lo][1];
}

export type FeedData = { events: FeedEvent[]; ctx: FeedCtx; fetched_at: string; prices: Record<string, number | null> };

export function feedData(): FeedData | null {
  const flows = read<{ fetched_at: string; events: FlowFileEvent[] }>("onchain/flows.json");
  const transfers = read<{ fetched_at: string; window_days: number; entities: Record<string, TransferEntity>; events: Transfer[] }>("onchain/transfers.json");
  if (!flows || !transfers) return null;
  const hourly = read<{ prices: Record<string, [number, number][]> }>("coingecko/hourly.json")?.prices ?? {};
  const snap = read<{ prices: Record<string, { usd: number | null }> }>("coingecko/mnav.json")?.prices ?? {};
  const valueAt = (coin: string, amount: number, ms: number) => (STABLE.has(coin) ? amount : (() => {
    const p = priceAt(hourly[coin], ms) ?? snap[coin]?.usd ?? null;
    return p === null ? null : amount * p;
  })());

  // holders: Solana funds and companies by registry id, other chains as the transfers file names them
  const holders: Record<string, FeedHolder> = {};
  const pages = new Map(rows().filter((r) => r.registry_id).map((r) => [r.registry_id!, r]));
  const chain = chainRows().rows;
  for (const [key, e] of Object.entries(transfers.entities)) {
    const [family, id] = key.split(":");
    const row = family === "solana" ? pages.get(id) : undefined;
    const size: Record<string, number> = {};
    if (family === "solana") {
      // a move as a share of what the holder reports; what we found when it reports nothing
      const oc = onchainEntity(id);
      const reported = row?.disclosed?.sol;
      if (reported || oc) size.solana = reported ?? oc!.total_sol;
    } else for (const c of chain.filter((c) => c.id === id)) size[c.coin] = (size[c.coin] ?? 0) + c.onchain;
    const href = row ? `/entity/${row.id}` : chain.some((c) => c.id === id) ? `/entity/${id}` : PANEL[e.kind];
    const outNote = family === "solana" ? undefined : ["btc", "evm"].map((d) => read<{ recurring_out?: { label: string } }>(`registry/${d}/${id}.json`)?.recurring_out?.label).find(Boolean);
    holders[key] = { name: e.name, ticker: row?.ticker ?? e.ticker, kind: e.kind, href, logo: logoOf({ id, name: e.name, kind: e.kind }), size, ...(outNote ? { outNote } : {}) };
  }

  const validators: Record<string, string> = {};
  for (const v of insights().validators) validators[v.vote] = validatorLabel(v);
  const forwards = read<{ forwards: Record<string, { org: string }> }>("onchain/forwards.json")?.forwards ?? {};

  const since = Date.parse(transfers.fetched_at) - transfers.window_days * 86_400_000;
  const sol: FeedEvent[] = flows.events
    .filter((e) => e.time >= since)
    .map((e) => ({
      chain: "solana" as Chain,
      coin: "solana",
      id: e.fund,
      type: e.type,
      amount: e.sol,
      time: e.time,
      tx: e.sig,
      cp: e.validator ?? e.counterparty ?? null,
      cpFund: e.counterparty_fund ?? null,
      ...(e.counterparty_label ? { cpLabel: { label: e.counterparty_label, kind: e.counterparty_kind ?? "exchange" } } : {}),
      ...(forwards[e.sig] ? { fwd: forwards[e.sig].org } : {}),
      usd: valueAt("solana", e.sol, e.time),
    }));
  const other: FeedEvent[] = transfers.events
    .filter((t) => t.chain !== "solana" && t.time >= since) // the file also keeps older moves for holder pages
    .map((t) => ({ chain: t.chain, coin: t.coin, id: t.id, type: t.type, amount: t.amount, time: t.time, tx: t.tx, ...(t.pending ? { pending: true } : {}), usd: valueAt(t.coin, t.amount, t.time) }));
  // amounts to 0.0001 and values to the dollar: all the page shows, and a lighter page
  const events = [...sol, ...other]
    .sort((a, b) => b.time - a.time)
    .map((e) => ({ ...e, amount: Math.round(e.amount * 1e4) / 1e4, usd: e.usd === null || e.usd === undefined ? e.usd : Math.round(e.usd) }));
  // keep only holders the feed shows, so the page carries no unused names
  const used = new Set(events.map((e) => `${familyOf(e.chain)}:${e.id}`));
  for (const e of events) if (e.cpFund) used.add(`solana:${e.cpFund}`);
  // every holder, not only those in the first rows: a live poll can bring a move from any of them
  const shown = holders;
  const usedVotes = new Set(events.filter((e) => e.type === "STAKE" || e.type === "UNSTAKE").map((e) => e.cp));
  const cgHashes = new Set((read<{ transfers: { hash: string }[] }>("coingecko/transfers.json")?.transfers ?? []).map((t) => t.hash));
  return {
    events,
    ctx: {
      holders: shown,
      validators: Object.fromEntries(Object.entries(validators).filter(([v]) => usedVotes.has(v))),
      indexed: [...cgHashes].filter((h) => events.some((e) => e.chain === "solana" && e.tx === h)),
    },
    fetched_at: transfers.fetched_at > flows.fetched_at ? transfers.fetched_at : flows.fetched_at,
    prices: Object.fromEntries(Object.entries(snap).map(([c, p]) => [c, p.usd])),
  };
}
