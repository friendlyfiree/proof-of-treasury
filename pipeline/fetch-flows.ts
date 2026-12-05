// Real SOL flows of attributed funds: every transaction that touches a fund address in the last
// WINDOW_DAYS, reduced to events. Writes data/onchain/flows.json.
// Each transaction is reduced to events by src/lib/sol-events.ts.
// Runs incrementally: it remembers the newest signature per address and only reads newer ones.
// A new address backfills WINDOW_DAYS of history; when that does not fit in READ_BUDGET_MS, the
// addresses not reached keep their cursor and the next run carries on from there.
import { readdirSync } from "node:fs";
import { readJson, writeJson } from "./lib/io.ts";
import { rpc, rpcCalls } from "./lib/solana.ts";
import { type FlowEvent, type SolTx, solEvents } from "../src/lib/sol-events.ts";

const OUT = "data/onchain/flows.json";
const WINDOW_DAYS = 32;
const MIN_SOL = 1;
const MAX_EVENTS = 4000;
const FOREVER = 365 * 86_400_000;
const READ_BUDGET_MS = Number(process.env.FLOWS_BUDGET_MIN ?? 15) * 60_000;
const WORKERS = 6;

type Registry = { entity_id: string; name: string; ticker: string | null; wallets: { address: string }[] };
type OnchainEntity = { stake_accounts: { address: string; withdrawer: string }[]; wallets: { address: string }[] };
type Sig = { signature: string; blockTime: number | null; err: unknown };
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

async function main(): Promise<void> {
  // addresses read before need only today's transactions, so they go first
  const queue = [...owner.keys()].sort((a, b) => Number(!(a in cursors)) - Number(!(b in cursors)));
  const total = queue.length;
  const seen = new Set((prev?.events ?? []).map((e) => e.sig));
  const stopAt = Date.now() + READ_BUDGET_MS;
  const fresh: FlowEvent[] = [];
  let read = 0;
  let done = 0;

  await Promise.all(
    Array.from({ length: WORKERS }, async () => {
      while (queue.length && Date.now() < stopAt) {
        const a = queue.shift()!;
        try {
          const list = await signatures(a);
          let complete = true;
          for (const s of list) {
            if (Date.now() >= stopAt) {
              complete = false;
              break;
            }
            if (seen.has(s.signature)) continue;
            seen.add(s.signature);
            const tx = await rpc<SolTx | null>("getTransaction", [s.signature, { encoding: "jsonParsed", maxSupportedTransactionVersion: 0, commitment: "finalized" }], FOREVER);
            read++;
            if (tx) fresh.push(...solEvents(s.signature, tx, keysOf, owner, MIN_SOL));
          }
          if (complete && list[0]) cursors[a] = list[0].signature;
          if (complete) done++;
        } catch (err) {
          console.log(`  skipped an address of ${owner.get(a)}: ${(err as Error).message}`); // its cursor stays, so the next run retries it
        }
      }
    }),
  );
  console.log(`Addresses: ${done} of ${total} up to date, transactions read: ${read}.${done < total ? " The rest continue on the next run." : ""}`);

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
