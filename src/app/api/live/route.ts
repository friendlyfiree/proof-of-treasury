import { NextResponse } from "next/server";
import raw from "../../../../data/onchain/transfers.json";
import mnav from "../../../../data/coingecko/mnav.json";
import { cgRequest, hasCgKey } from "@/lib/server/coingecko";
import { rpcPost } from "@/lib/server/rpc";
import { type FeedEvent, eventKey } from "@/lib/feed";
import { type SolTx, solEvents } from "@/lib/sol-events";
import { type Label, labelIndex } from "@/lib/labels";
import { BLOCKSCOUT, type BsTokenTransfer, type BsTx, type BtcTx, MIN_USD, type Transfer, btcTransfers, evmTransfers } from "@/lib/transfers";

// The newest transfers of the most recently active attributed addresses, read live on each chain and
// netted per entity like the daily file (data/onchain/transfers.json, pipeline/fetch-transfers.ts).
// Cached for 15 seconds: however many people watch, each source sees at most one round of calls per 15 s.
export const revalidate = 15;

type Hot = { address: string; id: string };
type File = { fetched_at: string; wst_rate: number; hot: Record<"bitcoin" | "ethereum" | "solana", Hot[]>; keys: Record<"bitcoin" | "ethereum" | "solana", Record<string, string[]>>; events: Transfer[] };
const file = raw as unknown as File;
const COINS = ["bitcoin", "ethereum", "solana", "tether", "usd-coin", "rain", "worldcoin-wld", "hyperliquid", "binancecoin", "avalanche-2"];
const ETH_HOT = 4;

const owner = (keys: Record<string, string[]>, lower = false) => new Map(Object.entries(keys).flatMap(([id, list]) => list.map((a) => [lower ? a.toLowerCase() : a, id] as const)));
const btcOwner = owner(file.keys.bitcoin);
const evmOwner = owner(file.keys.ethereum, true);
const solKeys = new Map(Object.entries(file.keys.solana).map(([id, list]) => [id, new Set(list)]));
const solOwner = owner(file.keys.solana);
let labelCache: Record<string, Label> | undefined;
const labels = () => (labelCache ??= labelIndex());
const knownSol = new Set(file.events.filter((e) => e.chain === "solana").map((e) => e.tx));

async function getJson<T>(url: string, init?: RequestInit): Promise<T> {
  // no cache option: the route itself is regenerated at most every 15 s (revalidate below)
  const res = await fetch(url, { ...init, signal: AbortSignal.timeout(8000) });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return (await res.json()) as T;
}
async function solRpc<T>(method: string, params: unknown[], keep = false): Promise<T> {
  const res = await rpcPost(JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }), keep ? { next: { revalidate: 86_400 } } : {});
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const body = (await res.json()) as { result: T; error?: { code: number } };
  if (body.error) throw new Error(`RPC ${body.error.code}`);
  return body.result;
}

// a transaction newer than the version a call allows answers -32015: read it again allowing version 1
const solTx = (sig: string) =>
  solRpc<SolTx | null>("getTransaction", [sig, { encoding: "jsonParsed", maxSupportedTransactionVersion: 0, commitment: "confirmed" }], true).catch((err: Error) => {
    if (!/-32015/.test(err.message)) throw err;
    return solRpc<SolTx | null>("getTransaction", [sig, { encoding: "jsonParsed", maxSupportedTransactionVersion: 1, commitment: "confirmed" }], true);
  });

async function bitcoin(): Promise<Transfer[]> {
  const lists = await Promise.all(file.hot.bitcoin.map((h) => getJson<BtcTx[]>(`https://mempool.space/api/address/${h.address}/txs`).catch(() => [])));
  return lists.flatMap((txs) => txs.slice(0, 10).flatMap((t) => btcTransfers(t, btcOwner)));
}

async function ethereum(): Promise<Transfer[]> {
  const out: Transfer[] = [];
  for (const h of file.hot.ethereum.slice(0, ETH_HOT)) {
    const [txs, tokens] = await Promise.all([
      getJson<{ items: BsTx[] }>(`${BLOCKSCOUT.ethereum}/addresses/${h.address}/transactions`).then((j) => j.items.slice(0, 10)).catch(() => []),
      getJson<{ items: BsTokenTransfer[] }>(`${BLOCKSCOUT.ethereum}/addresses/${h.address}/token-transfers?type=ERC-20`).then((j) => j.items.slice(0, 10)).catch(() => []),
    ]);
    out.push(...evmTransfers("ethereum", txs, tokens, evmOwner, file.wst_rate));
  }
  return out;
}

async function solana(): Promise<FeedEvent[]> {
  const since = Date.parse(file.fetched_at) / 1000 - 2 * 86_400;
  const sigs = new Map<string, number>();
  await Promise.all(
    file.hot.solana.map(async (h) => {
      const list = await solRpc<{ signature: string; blockTime: number | null; err: unknown }[]>("getSignaturesForAddress", [h.address, { limit: 5 }]).catch(() => []);
      for (const s of list) if (!s.err && !knownSol.has(s.signature) && (s.blockTime ?? 0) > since) sigs.set(s.signature, s.blockTime ?? 0);
    }),
  );
  const newest = [...sigs].sort((a, b) => b[1] - a[1]).slice(0, 8);
  const txs = await Promise.all(
    // a finished transaction never changes, so each one is read once and then served from the cache
    newest.map(([sig]) => solTx(sig).then((tx) => [sig, tx] as const).catch(() => [sig, null] as const)),
  );
  return txs.flatMap(([sig, tx]) =>
    tx
      ? solEvents(sig, tx, solKeys, solOwner).map((e) => {
          // a labeled counterparty goes out as its name only (labels: the POT_LABELS server variable, never shipped to the page)
          const l = !e.validator && e.counterparty ? labels()[e.counterparty] : undefined;
          return { chain: "solana" as const, coin: "solana", id: e.fund, type: e.type, amount: e.sol, time: e.time, tx: sig, cp: l ? null : (e.validator ?? e.counterparty ?? null), cpFund: e.counterparty_fund ?? null, cpLabel: l ? { label: l.label, kind: l.kind } : null };
        })
      : [],
  );
}

export async function GET() {
  const { url, headers } = cgRequest(`/simple/price?ids=${COINS.join(",")}&vs_currencies=usd`);
  const [btc, eth, sol, priceBody] = await Promise.all([
    bitcoin().catch(() => null),
    ethereum().catch(() => null),
    solana().catch(() => null),
    // without a key the prices stay null and the page keeps the hourly prices it was built with
    hasCgKey() ? fetch(url, { headers, next: { revalidate: 60 } }).then((r) => (r.ok ? (r.json() as Promise<Record<string, { usd: number }>>) : null)).catch(() => null) : null,
  ]);
  const prices = Object.fromEntries(COINS.map((c) => [c, priceBody?.[c]?.usd ?? null]));
  // small moves stay out; without live prices they are sized at the stored ones, which the answer does not pass on as live
  const saved = (mnav as unknown as { prices: Record<string, { usd: number | null }> }).prices;
  const big = (t: FeedEvent) => {
    const usd = prices[t.coin] ?? saved[t.coin]?.usd ?? null;
    return usd ? t.amount * usd >= MIN_USD : true;
  };
  const events = [...new Map([...(btc ?? []), ...(eth ?? []), ...(sol ?? [])].filter(big).map((t) => [eventKey(t), t])).values()].sort((a, b) => b.time - a.time).slice(0, 60);
  return NextResponse.json({
    attribution: "Prices: Powered by Coingecko API, https://www.coingecko.com/en/api",
    checked_at: new Date().toISOString(),
    baseline_at: file.fetched_at,
    polled: { bitcoin: btc ? file.hot.bitcoin.length : 0, ethereum: eth ? Math.min(ETH_HOT, file.hot.ethereum.length) : 0, solana: sol ? file.hot.solana.length : 0 },
    prices,
    events,
  });
}
