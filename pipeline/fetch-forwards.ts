// Deposit detection: when a fund sends SOL to an unlabeled address and that address passes SOL on to a
// labeled exchange address (data/registry/labels/) within 48 hours, the transfer was a deposit at that exchange.
// Reads data/onchain/flows.json, writes data/onchain/forwards.json. Without exchange labels it checks nothing.
import { readJson, writeJson } from "./lib/io.ts";
import { rpc, rpcCalls } from "./lib/solana.ts";
import { labelIndex } from "../src/lib/labels.ts";
import type { FlowEvent, SolTx } from "../src/lib/sol-events.ts";

const OUT = "data/onchain/forwards.json";
const WINDOW_MS = 48 * 3_600_000;
const MAX_TXS = 10; // a deposit address forwards soon; read at most this many of its transactions after the transfer

type Forward = { via: string; to: string; tx: string; time: number };
type File = { fetched_at: string; note: string; forwards: Record<string, Forward>; done: string[] };
type Sig = { signature: string; blockTime: number | null; err: unknown };

const flows = readJson<{ events: FlowEvent[] }>("data/onchain/flows.json");
const prev = readJson<File>(OUT);
const labels = labelIndex();
const exchanges = new Set(Object.entries(labels).filter(([, l]) => l.kind === "exchange").map(([a]) => a));
const forwards: Record<string, Forward> = {};
const done = new Set<string>();
const live = new Set((flows?.events ?? []).map((e) => e.sig));
// keep what is still in the flows window
for (const [sig, f] of Object.entries(prev?.forwards ?? {})) if (live.has(sig) && exchanges.has(f.to)) forwards[sig] = f;
for (const sig of prev?.done ?? []) if (live.has(sig)) done.add(sig);

async function forwardOf(e: FlowEvent): Promise<Forward | null> {
  const via = e.counterparty!;
  const end = e.time + WINDOW_MS;
  const sigs = await rpc<Sig[]>("getSignaturesForAddress", [via, { limit: 100, until: e.sig }], 30 * 60_000);
  const after = sigs.filter((s) => !s.err && s.blockTime && s.blockTime * 1000 >= e.time && s.blockTime * 1000 <= end).reverse().slice(0, MAX_TXS);
  for (const s of after) {
    const tx = await rpc<SolTx | null>("getTransaction", [s.signature, { encoding: "jsonParsed", maxSupportedTransactionVersion: 0 }], 7 * 86_400_000);
    if (!tx?.meta || tx.meta.err) continue;
    const keys = tx.transaction.message.accountKeys.map((k) => k.pubkey);
    const delta = (k: string) => (keys.includes(k) ? tx.meta!.postBalances[keys.indexOf(k)] - tx.meta!.preBalances[keys.indexOf(k)] : 0);
    if (delta(via) >= 0) continue;
    const to = keys.find((k) => exchanges.has(k) && delta(k) > 0);
    if (to) return { via, to, tx: s.signature, time: (tx.blockTime ?? s.blockTime!) * 1000 };
  }
  return null;
}

async function main() {
  const now = Date.now();
  const todo = exchanges.size
    ? (flows?.events ?? []).filter((e) => e.type === "OUT" && e.counterparty && !e.counterparty_fund && !labels[e.counterparty] && !forwards[e.sig] && !done.has(e.sig))
    : [];
  let found = 0;
  for (const e of todo) {
    try {
      const f = await forwardOf(e);
      if (f) {
        forwards[e.sig] = f;
        found++;
      }
      if (f || now > e.time + WINDOW_MS) done.add(e.sig); // final once its 48 hours are over
    } catch (err) {
      console.log(`skip ${e.sig}: ${(err as Error).message}`);
    }
  }
  writeJson(OUT, {
    fetched_at: new Date().toISOString(),
    note: "Fund transfers to an unlabeled address that passed SOL on to a labeled exchange address within 48 hours, keyed by the fund's transfer signature.",
    forwards,
    done: [...done],
  });
  console.log(`Forwards: ${exchanges.size} exchange addresses, ${todo.length} transfers checked, ${found} new deposits, ${Object.keys(forwards).length} in window, ${rpcCalls()} RPC calls.`);
}

main();
