// Real SOL flows of attributed funds: every transaction that touches a fund address in the last
// WINDOW_DAYS, reduced to events. Writes data/onchain/flows.json.
//
// For each transaction and fund, the SOL balance changes of the fund's own accounts are summed:
// registry addresses, known stake accounts and their withdraw authorities, plus stake accounts
// created or split in the same transaction for one of those authorities. Net in = IN, net out = OUT;
// moves inside the fund cancel out. Stake delegations and deactivations are kept as STAKE and UNSTAKE.
// Runs incrementally: it remembers the newest signature per address and only reads newer ones.
import { readdirSync } from "node:fs";
import { readJson, writeJson } from "./lib/io.ts";
import { LAMPORTS_PER_SOL, STAKE_PROGRAM, rpc, rpcCalls } from "./lib/solana.ts";

const OUT = "data/onchain/flows.json";
const WINDOW_DAYS = 32;
const MIN_SOL = 1;
const MAX_EVENTS = 4000;
const FOREVER = 365 * 86_400_000;

type Registry = { entity_id: string; name: string; ticker: string | null; wallets: { address: string }[] };
type OnchainEntity = { stake_accounts: { address: string; withdrawer: string }[]; wallets: { address: string }[] };
type Sig = { signature: string; blockTime: number | null; err: unknown };
type Ix = { programId: string; program?: string; parsed?: { type: string; info: Record<string, any> } };
type Tx = {
  blockTime: number | null;
  meta: { err: unknown; preBalances: number[]; postBalances: number[]; innerInstructions?: { instructions: Ix[] }[] } | null;
  transaction: { message: { accountKeys: { pubkey: string }[]; instructions: Ix[] } };
};

export type FlowEvent = {
  sig: string;
  time: number;
  fund: string;
  type: "IN" | "OUT" | "STAKE" | "UNSTAKE";
  sol: number;
  counterparty?: string;
  counterparty_fund?: string;
  validator?: string;
};
type FlowFile = { fetched_at: string; window_days: number; cursors: Record<string, string>; events: FlowEvent[] };

const funds = readdirSync("data/registry/entities")
  .filter((f) => f.endsWith(".json"))
  .map((f) => readJson<Registry>(`data/registry/entities/${f}`)!)
  .filter((e) => e.wallets.length);

// every key a fund controls, and which fund owns each key
const owner = new Map<string, string>();
const keysOf = new Map<string, Set<string>>();
for (const f of funds) {
  const keys = new Set(f.wallets.map((w) => w.address));
  const oc = readJson<OnchainEntity>(`data/onchain/entities/${f.entity_id}.json`);
  for (const s of oc?.stake_accounts ?? []) {
    keys.add(s.address);
    keys.add(s.withdrawer);
  }
  keysOf.set(f.entity_id, keys);
  for (const k of keys) if (!owner.has(k)) owner.set(k, f.entity_id);
}

const prev = readJson<FlowFile>(OUT);
const cursors: Record<string, string> = { ...(prev?.cursors ?? {}) };
const cutoff = Date.now() / 1000 - WINDOW_DAYS * 86_400;

async function signatures(address: string): Promise<Sig[]> {
  const out: Sig[] = [];
  let before: string | undefined;
  for (let page = 0; page < 3; page++) {
    const batch = await rpc<Sig[]>("getSignaturesForAddress", [address, { limit: 1000, before, until: cursors[address] }], 30 * 60_000);
    out.push(...batch.filter((s) => !s.err && (s.blockTime ?? 0) >= cutoff));
    if (batch.length < 1000 || (batch.at(-1)?.blockTime ?? 0) < cutoff) break;
    before = batch.at(-1)!.signature;
  }
  return out;
}

function instructions(tx: Tx): Ix[] {
  return [...tx.transaction.message.instructions, ...(tx.meta?.innerInstructions ?? []).flatMap((i) => i.instructions)];
}

function events(sig: string, tx: Tx): FlowEvent[] {
  if (!tx.meta || tx.meta.err || !tx.blockTime) return [];
  const keys = tx.transaction.message.accountKeys.map((k) => k.pubkey);
  const delta = keys.map((_, i) => (tx.meta!.postBalances[i] - tx.meta!.preBalances[i]) / LAMPORTS_PER_SOL);
  const post = (k: string) => tx.meta!.postBalances[keys.indexOf(k)] / LAMPORTS_PER_SOL;
  const ixs = instructions(tx).filter((i) => i.programId === STAKE_PROGRAM && i.parsed);
  const out: FlowEvent[] = [];

  for (const f of funds) {
    const mine = new Set([...keysOf.get(f.entity_id)!].filter((k) => keys.includes(k)));
    if (!mine.size) continue;
    // stake accounts born in this transaction for one of the fund's authorities
    for (const i of ixs) {
      const { type, info } = i.parsed!;
      const withdrawer = info.authorized?.withdrawer ?? info.withdrawer;
      if ((type === "initialize" || type === "initializeChecked") && withdrawer && keysOf.get(f.entity_id)!.has(withdrawer)) mine.add(info.stakeAccount);
      if (type === "split" && mine.has(info.stakeAccount)) mine.add(info.newSplitAccount);
    }
    const time = tx.blockTime * 1000;
    const net = keys.reduce((a, k, i) => a + (mine.has(k) ? delta[i] : 0), 0);
    if (Math.abs(net) >= MIN_SOL) {
      // counterparty: the outside account that moved most the other way
      let best = -1;
      keys.forEach((k, i) => {
        if (mine.has(k)) return;
        if (best === -1 || (net > 0 ? delta[i] < delta[best] : delta[i] > delta[best])) best = i;
      });
      const cp = best >= 0 && Math.abs(delta[best]) >= MIN_SOL / 2 ? keys[best] : undefined;
      const cpFund = cp ? owner.get(cp) : undefined;
      out.push({ sig, time, fund: f.entity_id, type: net > 0 ? "IN" : "OUT", sol: Math.abs(net), counterparty: cp, counterparty_fund: cpFund && cpFund !== f.entity_id ? cpFund : undefined });
    }
    for (const i of ixs) {
      const { type, info } = i.parsed!;
      if (!mine.has(info.stakeAccount)) continue;
      if (type === "delegate") out.push({ sig, time, fund: f.entity_id, type: "STAKE", sol: post(info.stakeAccount), validator: info.voteAccount });
      if (type === "deactivate") out.push({ sig, time, fund: f.entity_id, type: "UNSTAKE", sol: post(info.stakeAccount) });
    }
  }
  return out.filter((e) => e.sol >= MIN_SOL);
}

async function main(): Promise<void> {
  const addresses = [...owner.keys()];
  const seen = new Set((prev?.events ?? []).map((e) => e.sig));
  const sigs = new Map<string, number>();
  for (const a of addresses) {
    const list = await signatures(a);
    if (list[0]) cursors[a] = list[0].signature;
    for (const s of list) if (!seen.has(s.signature)) sigs.set(s.signature, s.blockTime ?? 0);
  }
  console.log(`Addresses: ${addresses.length}, new transactions: ${sigs.size}`);

  const fresh: FlowEvent[] = [];
  for (const sig of sigs.keys()) {
    const tx = await rpc<Tx | null>("getTransaction", [sig, { encoding: "jsonParsed", maxSupportedTransactionVersion: 0, commitment: "finalized" }], FOREVER);
    if (tx) fresh.push(...events(sig, tx));
  }

  const keep = (prev?.events ?? []).filter((e) => e.time >= cutoff * 1000);
  const all = [...fresh, ...keep].sort((a, b) => b.time - a.time).slice(0, MAX_EVENTS);
  writeJson(OUT, { fetched_at: new Date().toISOString(), window_days: WINDOW_DAYS, cursors, events: all });

  const by = new Map<string, Record<string, number>>();
  for (const e of all) {
    const m = by.get(e.fund) ?? {};
    m[e.type] = (m[e.type] ?? 0) + e.sol;
    by.set(e.fund, m);
  }
  console.log(`Events: ${all.length} (${fresh.length} new). RPC calls: ${rpcCalls()}.`);
  for (const [f, m] of by) console.log(`  ${f}: ${Object.entries(m).map(([k, v]) => `${k} ${Math.round(v).toLocaleString("en-US")}`).join(", ")}`);
}

await main();
