// The live feed's shared model: raw events from the daily files or /api/live, and how each one is
// described (label, counterparty, share of the holder, value). Pure: runs on the server and in the browser.
import type { Chain } from "./transfers";
import * as f from "./format";

export type FeedType = "IN" | "OUT" | "STAKE" | "UNSTAKE";

export type FeedEvent = {
  chain: Chain;
  coin: string;
  /** registry id of the holder, unique within its chain family (see entityKey) */
  id: string;
  type: FeedType;
  amount: number;
  /** ms */
  time: number;
  tx: string;
  /** Bitcoin: seen in the mempool, not yet in a block */
  pending?: boolean;
  /** Solana: the other side (wallet for IN/OUT, vote account for STAKE/UNSTAKE) */
  cp?: string | null;
  /** Solana: the other side is another attributed fund */
  cpFund?: string | null;
  /** USD at the price of the transfer's hour (CoinGecko), set on the server */
  usd?: number | null;
};

export type FeedHolder = {
  name: string;
  ticker: string | null;
  kind: "etf" | "treasury_company" | "government";
  href: string;
  logo: string | null;
  /** what the holder has on-chain at the snapshot, per coin */
  size: Record<string, number>;
};

export type FeedCtx = {
  /** by entityKey(chain, id) */
  holders: Record<string, FeedHolder>;
  /** Solana vote account -> display name */
  validators: Record<string, string>;
  /** address -> label with its kind, from data/registry/counterparties.json */
  labels: Record<string, { label: string; kind: string }>;
};

export const familyOf = (chain: Chain) => (chain === "solana" || chain === "bitcoin" ? chain : "evm");
export const holderKey = (e: Pick<FeedEvent, "chain" | "id">) => `${familyOf(e.chain)}:${e.id}`;
export const eventKey = (e: FeedEvent) => `${e.chain}:${e.tx}:${e.id}:${e.coin}:${e.type}`;

/** Large: worth $1M or more, or 0.5% or more of what the holder has on-chain. */
export const LARGE_USD = 1_000_000;
export const LARGE_SHARE = 0.005;
/** Moves under 100 SOL, or under the same value in another coin, are hidden by default. */
export const SMALL_SOL = 100;

export const UNIT: Record<string, string> = { solana: "SOL", bitcoin: "BTC", ethereum: "ETH", "avalanche-2": "AVAX", tether: "USDT", "usd-coin": "USDC" };

export type Described = {
  label: string;
  /** "to Coinbase Prime", "from unlabeled wallet 9ehU…o8VY", "at Coinbase 02" */
  counterparty: string;
  share: number | null;
  usd: number | null;
  large: boolean;
  holder: FeedHolder | null;
};

export function describe(e: FeedEvent, ctx: FeedCtx, livePrice?: number | null): Described {
  const holder = ctx.holders[holderKey(e)] ?? null;
  const usd = e.usd ?? (livePrice ? e.amount * livePrice : null);
  const size = holder?.size[e.coin];
  const share = size ? e.amount / size : null;
  const large = (usd ?? 0) >= LARGE_USD || (share ?? 0) >= LARGE_SHARE;
  const named = e.cp ? ctx.labels[e.cp] : undefined;
  const fund = e.cpFund ? ctx.holders[`solana:${e.cpFund}`] : undefined;
  const wallet = (a: string | null | undefined) => (a ? `unlabeled wallet ${f.shortAddress(a)}` : "unlabeled wallet");
  const to = e.type === "OUT" ? "to" : "from";
  let label: string;
  let counterparty: string;
  if (e.type === "STAKE" || e.type === "UNSTAKE") {
    label = e.type === "STAKE" ? "Stake" : "Unstake";
    const v = e.cp ? (ctx.validators[e.cp] ?? `validator ${f.shortAddress(e.cp)}`) : null;
    counterparty = v ? `${e.type === "STAKE" ? "with" : "from"} ${v}` : "";
  } else if (fund) {
    label = "Fund to fund";
    counterparty = `${to} ${fund.ticker ?? fund.name}`;
  } else if (named) {
    label = named.kind === "exchange" ? (e.type === "OUT" ? "To exchange" : "From exchange") : e.type === "OUT" ? "Outflow" : "New inflow";
    counterparty = `${to} ${named.label}`;
  } else {
    label = e.type === "OUT" ? "Outflow" : "New inflow";
    counterparty = e.chain === "solana" ? `${to} ${wallet(e.cp)}` : "";
  }
  return { label, counterparty, share, usd, large, holder };
}

/** Value of 100 SOL in USD, the default cut for small moves in any coin. */
export function smallCut(solPrice: number | null): number {
  return SMALL_SOL * (solPrice ?? 0);
}
