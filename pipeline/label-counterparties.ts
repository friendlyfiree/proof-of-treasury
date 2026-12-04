// Names the other side of fund transfers on Solana from the analyst's private labels (see src/lib/labels.ts).
// 1. A transfer to or from a labeled exchange, custodian or OTC address gets the label's name, and the address
//    itself is dropped from data/onchain/flows.json: the repository holds names on transfers, never the list.
// 2. Deposit detection: a fund's SOL sent to an unlabeled address that passes SOL on to a labeled exchange address
//    within 48 hours went to that exchange (data/onchain/forwards.json, keyed by the fund's transfer signature).
// Without labels (no POT_LABELS, no .private/labels.json) it changes nothing. It never logs an address.
import { readJson, writeJson } from "./lib/io.ts";
import { rpc, rpcCalls } from "./lib/solana.ts";
import { labelIndex } from "../src/lib/labels.ts";
import type { FlowEvent, SolTx } from "../src/lib/sol-events.ts";

const FLOWS = "data/onchain/flows.json";
const OUT = "data/onchain/forwards.json";
const WINDOW_MS = 48 * 3_600_000;
const MAX_TXS = 10; // a deposit address forwards soon; read at most this many of its transactions after the transfer

type Event = FlowEvent & { counterparty_label?: string; counterparty_kind?: string };
type Forward = { via: string; org: string; tx: string; time: number };
type File = { fetched_at: string; note: string; forwards: Record<string, Forward>; done: string[] };
type Sig = { signature: string; blockTime: number | null; err: unknown };

const labels = labelIndex();
const exchanges = new Set(Object.entries(labels).filter(([, l]) => l.kind === "exchange").map(([a]) => a));

async function forwardOf(e: Event): Promise<Forward | null> {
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
    if (to) return { via, org: labels[to].org, tx: s.signature, time: (tx.blockTime ?? s.blockTime!) * 1000 };
  }
  return null;
}

async function main() {
  if (!Object.keys(labels).length) {
    console.log("Counterparties: no private labels, nothing to name.");
    return;
  }
  const flows = readJson<{ events: Event[] } & Record<string, unknown>>(FLOWS);
  if (!flows) return;

  let named = 0;
  for (const e of flows.events) {
    const l = e.counterparty ? labels[e.counterparty] : undefined;
    if (!l) continue;
    e.counterparty_label = l.label;
    e.counterparty_kind = l.kind;
    delete e.counterparty;
    named++;
  }
  writeJson(FLOWS, flows);

  const prev = readJson<File>(OUT);
  const live = new Set(flows.events.map((e) => e.sig));
  const forwards: Record<string, Forward> = {};
  const done = new Set<string>();
  for (const [sig, f] of Object.entries(prev?.forwards ?? {})) if (live.has(sig) && f.org) forwards[sig] = f;
  for (const sig of prev?.done ?? []) if (live.has(sig)) done.add(sig);

  const now = Date.now();
  const todo = flows.events.filter((e) => e.type === "OUT" && e.counterparty && !e.counterparty_fund && !forwards[e.sig] && !done.has(e.sig));
  let found = 0;
  for (const e of todo) {
    try {
      const f = await forwardOf(e);
      if (f) {
        forwards[e.sig] = f;
        found++;
      }
      if (f || now > e.time + WINDOW_MS) done.add(e.sig); // final once its 48 hours are over
    } catch {
      console.log("forward check skipped for one transfer");
    }
  }
  writeJson(OUT, {
    fetched_at: new Date().toISOString(),
    note: "Fund transfers to an unlabeled address that passed SOL on to a labeled exchange within 48 hours, keyed by the fund's transfer signature.",
    forwards,
    done: [...done],
  });
  console.log(`Counterparties: ${named} transfers named, ${todo.length} checked for a forward, ${found} new deposits, ${Object.keys(forwards).length} in window, ${rpcCalls()} RPC calls.`);
}

main();
