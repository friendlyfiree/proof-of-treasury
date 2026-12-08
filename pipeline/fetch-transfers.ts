// Latest transfers of every attributed ETF, treasury company and government, across chains, for the live
// feed. Writes data/onchain/transfers.json with the last WINDOW_DAYS of transfers worth MIN_USD or more:
// - Solana: IN and OUT events from data/onchain/flows.json (run fetch-flows.ts first).
// - Bitcoin: the latest transactions of each address, through Esplora (mempool.space, blockstream.info).
// - Ethereum: native ETH and known tokens (stETH, wstETH, WETH, USDT, USDC, WLD), through Blockscout.
// - Arbitrum: RAIN, through Coingecko's on-chain wallet transfers. Avalanche C-Chain: native AVAX, through Routescan.
// Also writes, per chain, the most recently active addresses ("hot"), which /api/live polls every few
// seconds, and the keys it needs to net new transactions the same way. BNB and HYPE are not read yet.
import { existsSync, readdirSync } from "node:fs";
import { readJson, writeJson } from "./lib/io.ts";
import { esplora } from "./lib/esplora.ts";
import type { RegistryEntity } from "./lib/registry.ts";
import type { FlowEvent } from "../src/lib/sol-events.ts";
import {
  BLOCKSCOUT,
  ROUTESCAN_AVAX,
  type BsTokenTransfer,
  type BsTx,
  type BtcTx,
  EVM_CHAIN_OF,
  type EvmChain,
  MIN_USD,
  type Transfer,
  type TransferEntity,
  btcTransfers,
  evmTransfers,
  transferKey,
} from "../src/lib/transfers.ts";

const OUT = "data/onchain/transfers.json";
const WINDOW_DAYS = 30;
const MAX_EVENTS = 500;
// Holder pages also list older moves: up to OLDER_PER_HOLDER per holder from the last HISTORY_DAYS, taken
// from the same pages of each address, so no extra requests. Solana keeps the window of flows.json.
const HISTORY_DAYS = 180;
const OLDER_PER_HOLDER = 20;
const HOT = { bitcoin: 8, ethereum: 4, solana: 8 };
const cutoff = Date.now() - WINDOW_DAYS * 86_400_000;
const historyCutoff = Date.now() - HISTORY_DAYS * 86_400_000;
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

const load = (dir: string) => (existsSync(dir) ? readdirSync(dir).filter((f) => f.endsWith(".json")).map((f) => readJson<RegistryEntity>(`${dir}/${f}`)!) : []);
const sol = load("data/registry/entities").filter((e) => e.wallets.length);
const btc = load("data/registry/btc");
const evm = load("data/registry/evm");

const entities: Record<string, TransferEntity> = {};
for (const [family, list] of [["solana", sol], ["bitcoin", btc], ["evm", evm]] as const)
  for (const e of list) entities[`${family}:${e.entity_id}`] = { name: e.name, ticker: e.ticker, kind: e.kind };

const prices = readJson<{ prices: Record<string, { usd: number | null }> }>("data/coingecko/mnav.json")?.prices ?? {};
const big = (t: Transfer) => {
  const usd = prices[t.coin]?.usd;
  return usd ? t.amount * usd >= MIN_USD : true;
};
const lastSeen = new Map<string, number>(); // address -> newest transaction time
const seen = (a: string, t: number) => lastSeen.set(a, Math.max(lastSeen.get(a) ?? 0, t));

/** Runs fn over items, n at a time. */
async function pool<T>(items: T[], n: number, fn: (x: T) => Promise<void>) {
  const queue = [...items];
  await Promise.all(Array.from({ length: n }, async () => {
    while (queue.length) await fn(queue.shift()!);
  }));
}

const events: Transfer[] = [];
const problems: string[] = [];

// Solana, from the flows already read by fetch-flows.ts
const flows = readJson<{ events: FlowEvent[] }>("data/onchain/flows.json")?.events ?? [];
for (const e of flows)
  if ((e.type === "IN" || e.type === "OUT") && e.time >= cutoff) events.push({ chain: "solana", coin: "solana", id: e.fund, type: e.type, amount: e.sol, time: e.time, tx: e.sig });

// Bitcoin
const btcOwner = new Map(btc.flatMap((e) => e.wallets.map((w) => [w.address, e.entity_id] as const)));
// addresses the daily Bitcoin read followed a holder's coins to, or through, so a custody move is not counted as an outflow
for (const e of readJson<{ entities: { id: string; addresses: { address: string; followed_from?: string }[]; followed_through?: string[] }[] }>("data/onchain/btc.json")?.entities ?? [])
  for (const a of [...e.addresses.filter((x) => x.followed_from).map((x) => x.address), ...(e.followed_through ?? [])]) if (!btcOwner.has(a)) btcOwner.set(a, e.id);
const btcTxs = new Map<string, BtcTx>();
for (const e of btc)
  for (const w of e.wallets) {
    try {
      const txs = await esplora<BtcTx[]>(`/address/${w.address}/txs`);
      for (const t of txs) {
        if (!t.status.confirmed) continue;
        seen(w.address, t.status.block_time! * 1000);
        btcTxs.set(t.txid, t);
      }
    } catch (err) {
      problems.push(`bitcoin ${e.entity_id} ${w.address}: ${(err as Error).message}`);
    }
    await sleep(250);
  }
for (const t of btcTxs.values()) events.push(...btcTransfers(t, btcOwner));

// Ethereum and Arbitrum
const evmOwner = new Map(evm.flatMap((e) => e.wallets.map((w) => [w.address.toLowerCase(), e.entity_id] as const)));
const chainsOf = (e: RegistryEntity) => [...new Set((e.coins ?? []).map((c) => EVM_CHAIN_OF[c]).filter(Boolean))];
const wstRate = await fetch("https://ethereum-rpc.publicnode.com", {
  method: "POST",
  headers: { "content-type": "application/json" },
  body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "eth_call", params: [{ to: "0x7f39C581F595B53c5cb19bD0b3f8dA6c935E2Ca0", data: "0x035faf82" }, "latest"] }),
  signal: AbortSignal.timeout(20_000),
})
  .then((r) => r.json() as Promise<{ result: string }>)
  .then((j) => Number(BigInt(j.result)) / 1e18)
  .catch(() => 1);

async function blockscout<T>(chain: keyof typeof BLOCKSCOUT, path: string): Promise<T[]> {
  for (let attempt = 0; ; attempt++) {
    const res = await fetch(`${BLOCKSCOUT[chain]}${path}`, { signal: AbortSignal.timeout(20_000) }).catch((err: Error) => err);
    if (!(res instanceof Error) && res.ok) return ((await res.json()) as { items: T[] }).items ?? [];
    if (attempt >= 5) throw new Error(res instanceof Error ? res.message : `HTTP ${res.status} for ${path}`);
    await sleep(3000 * (attempt + 1)); // Blockscout allows a few requests per second without a key
  }
}
const jobs = evm.flatMap((e) => chainsOf(e).flatMap((chain) => e.wallets.map((w) => ({ e, chain, a: w.address }))));
const evmBy: Record<EvmChain, { txs: BsTx[]; tokens: BsTokenTransfer[] }> = { ethereum: { txs: [], tokens: [] }, arbitrum: { txs: [], tokens: [] }, avalanche: { txs: [], tokens: [] } };
type RsTx = { hash: string; timeStamp: string; from: string; to: string; value: string; isError: string };
async function routescan(address: string): Promise<BsTx[]> {
  const res = await fetch(`${ROUTESCAN_AVAX}?module=account&action=txlist&address=${address}&page=1&offset=50&sort=desc`, { signal: AbortSignal.timeout(20_000) });
  const body = (await res.json()) as { result: RsTx[] | string };
  if (!Array.isArray(body.result)) return [];
  return body.result.map((t) => ({ hash: t.hash, timestamp: new Date(Number(t.timeStamp) * 1000).toISOString(), from: { hash: t.from }, to: { hash: t.to }, value: t.value, result: t.isError === "0" ? "success" : "error" }));
}
// Arbitrum: Coingecko's on-chain transfers of each wallet, in windows of up to 30 days back HISTORY_DAYS
// (Blockscout's Arbitrum API answers 403 behind a browser check). Loaded on first use, so the other
// chains still run without a Coingecko key.
type CgTransfer = { attributes: { tx_hash: string; block_timestamp: string; from_address: string; to_address: string; token_address: string; amount_raw: string; decimals: number } };
type CgTransfers = { data: CgTransfer[]; meta?: { next_cursor?: string | null } };
async function coingecko(network: string, address: string): Promise<BsTokenTransfer[]> {
  const { cg } = await import("./lib/coingecko.ts");
  const out: BsTokenTransfer[] = [];
  const now = Math.floor(Date.now() / 1000);
  for (let to = now; to > now - HISTORY_DAYS * 86_400; to -= 30 * 86_400) {
    let cursor: string | null = null;
    for (let page = 0; page < 5; page++) {
      const params: Record<string, string> = { from: String(to - 30 * 86_400 + 1), to: String(to), per_page: "300", ...(cursor ? { cursor } : {}) };
      const { body }: { body: CgTransfers } = await cg<CgTransfers>(`/onchain/networks/${network}/wallets/${address}/transfers`, params, 30 * 60_000);
      for (const { attributes: t } of body.data)
        out.push({ transaction_hash: t.tx_hash, timestamp: t.block_timestamp, from: { hash: t.from_address }, to: { hash: t.to_address }, total: { value: t.amount_raw, decimals: String(t.decimals) }, token: { address: t.token_address } });
      cursor = body.meta?.next_cursor ?? null;
      if (!cursor) break;
    }
  }
  return out;
}
await pool(jobs, 2, async ({ e, chain, a }) => {
  await sleep(400);
  try {
    const txs = chain === "avalanche" ? await routescan(a) : chain === "ethereum" ? await blockscout<BsTx>(chain, `/addresses/${a}/transactions`) : [];
    const tokens = chain === "avalanche" ? [] : chain === "arbitrum" ? await coingecko("arbitrum", a) : await blockscout<BsTokenTransfer>(chain, `/addresses/${a}/token-transfers?type=ERC-20`);
    for (const t of [...txs.map((x) => x.timestamp), ...tokens.map((x) => x.timestamp)]) seen(a.toLowerCase(), Date.parse(t));
    evmBy[chain].txs.push(...txs);
    evmBy[chain].tokens.push(...tokens);
  } catch (err) {
    problems.push(`${chain} ${e.entity_id} ${a}: ${(err as Error).message}`);
  }
});
for (const chain of ["ethereum", "arbitrum", "avalanche"] as const) {
  const uniq = <T>(list: T[], k: (x: T) => string) => [...new Map(list.map((x) => [k(x), x])).values()];
  const txs = uniq(evmBy[chain].txs, (t) => t.hash);
  const tokens = uniq(evmBy[chain].tokens, (t) => `${t.transaction_hash}:${t.from.hash}:${t.to?.hash}:${t.total?.value}:${t.token.address_hash ?? t.token.address}`);
  events.push(...evmTransfers(chain, txs, tokens, evmOwner, wstRate));
}
// A chain with a failed read keeps the moves of the last file, so an outage, or a Demo key without wallet
// transfers on Coingecko, does not empty a holder's list. The dedupe below drops the repeats.
const failed = new Set(problems.map((p) => p.split(" ")[0]));
if (failed.size) events.push(...(readJson<{ events: Transfer[] }>(OUT)?.events ?? []).filter((t) => failed.has(t.chain)));

// Keep the window, drop dust, dedupe, newest first; then a few older moves per holder for its page
const unique = [...new Map(events.filter((t) => t.time >= historyCutoff && big(t)).map((t) => [transferKey(t), t])).values()].sort((a, b) => b.time - a.time);
const older = new Map<string, number>();
const all = [
  ...unique.filter((t) => t.time >= cutoff).slice(0, MAX_EVENTS),
  ...unique.filter((t) => t.time < cutoff && (older.set(t.id, (older.get(t.id) ?? 0) + 1).get(t.id) ?? 0) <= OLDER_PER_HOLDER),
];
if (!all.length) {
  console.log("No transfers found, keeping the previous file.");
  process.exit(0);
}

// Addresses /api/live polls: the most recently active ones per chain
const hottest = (owner: Map<string, string>, n: number) =>
  [...owner.keys()].filter((a) => lastSeen.has(a)).sort((a, b) => lastSeen.get(b)! - lastSeen.get(a)!).slice(0, n).map((address) => ({ address, id: owner.get(address)! }));
const solLast = new Map<string, number>();
for (const e of flows) solLast.set(e.fund, Math.max(solLast.get(e.fund) ?? 0, e.time));
type OnchainEntity = { stake_accounts?: { address: string; withdrawer: string }[]; wallets?: { address: string; sol: number }[] };
const solKeys: Record<string, string[]> = {};
const solHot: { address: string; id: string }[] = [];
for (const e of sol) {
  const oc = readJson<OnchainEntity>(`data/onchain/entities/${e.entity_id}.json`);
  solKeys[e.entity_id] = [...new Set([...e.wallets.map((w) => w.address), ...(oc?.stake_accounts ?? []).flatMap((s) => [s.address, s.withdrawer])])];
}
for (const e of [...sol].filter((e) => solLast.has(e.entity_id)).sort((a, b) => solLast.get(b.entity_id)! - solLast.get(a.entity_id)!)) {
  const bal = new Map((readJson<OnchainEntity>(`data/onchain/entities/${e.entity_id}.json`)?.wallets ?? []).map((w) => [w.address, w.sol]));
  const top = e.wallets.map((w) => w.address).sort((a, b) => (bal.get(b) ?? 0) - (bal.get(a) ?? 0)).slice(0, 2);
  for (const address of top) if (solHot.length < HOT.solana) solHot.push({ address, id: e.entity_id });
}
const group = (owner: Map<string, string>) => {
  const g: Record<string, string[]> = {};
  for (const [a, id] of owner) (g[id] ??= []).push(a);
  return g;
};

writeJson(OUT, {
  note: `Transfers of attributed ETFs, treasury companies and governments over the last ${WINDOW_DAYS} days, worth ${MIN_USD} USD or more at the current Coingecko price, netted per entity. Solana from fetch-flows.ts, Bitcoin through Esplora, Ethereum through Blockscout, Arbitrum through Coingecko, Avalanche through Routescan. Holder pages also keep older transfers, back ${HISTORY_DAYS} days. BNB and HYPE are not read yet.`,
  fetched_at: new Date().toISOString(),
  window_days: WINDOW_DAYS,
  history_days: HISTORY_DAYS,
  entities,
  hot: { bitcoin: hottest(btcOwner, HOT.bitcoin), ethereum: hottest(evmOwner, HOT.ethereum), solana: solHot },
  keys: { bitcoin: group(btcOwner), ethereum: group(evmOwner), solana: solKeys },
  wst_rate: wstRate,
  events: all,
});

const by = new Map<string, number>();
for (const t of all) by.set(t.chain, (by.get(t.chain) ?? 0) + 1);
console.log(`Transfers: ${all.length} (${[...by].map(([c, n]) => `${c} ${n}`).join(", ")}), newest ${new Date(all[0].time).toISOString()}.`);
if (problems.length) console.log(`Problems (${problems.length}):\n- ${problems.slice(0, 10).join("\n- ")}`);
