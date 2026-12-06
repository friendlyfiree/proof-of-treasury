// When SOL entered each ETF from outside. Every transaction of a fund's custody and authority wallets is reduced to the
// SOL that crossed the fund's edge: the balance change of all its addresses together (wallets, stake accounts, and
// accounts its authorities create or sign for). Moves between its own accounts add up to nothing; what comes in from
// outside is an arrival, what leaves is an outflow. Writes data/onchain/arrivals.json; derive-underwater.ts prices it.
//
// Every move inside a fund needs a fund authority's signature (withdraw, split, merge, a new stake account), so the
// authorities' own histories hold all of them. Staking rewards and MEV tips credit stake accounts without one: they
// are not arrivals, and show up as the gap between arrivals and the SOL held now.
//
// Runs incrementally: it keeps the newest signature per wallet and only reads newer ones.
// --fetch-only reads the chain into the disk cache without writing anything.
import { readdirSync } from "node:fs";
import { readJson, writeJson } from "./lib/io.ts";
import { STAKE_PROGRAM, rpc } from "./lib/solana.ts";

const OUT = "data/onchain/arrivals.json";
const MIN_SOL = 1; // smaller net changes are fees and rent
const NOT_PRICED = new Set(["grayscale-gsol"]); // a converted 2021 trust: its SOL predates the ETF
const YEAR = 365 * 86_400_000;
const FETCH_ONLY = process.argv.includes("--fetch-only");

type Sig = { signature: string; blockTime: number | null; err: unknown };
type Ix = { program?: string; programId: string; parsed?: { type: string; info: Record<string, unknown> } };
type Tx = {
  blockTime: number;
  transaction: { signatures: string[]; message: { accountKeys: { pubkey: string }[]; instructions: Ix[] } };
  meta: { err: unknown; preBalances: number[]; postBalances: number[]; innerInstructions?: { index: number; instructions: Ix[] }[] };
};
type Stake = { address: string; staker: string; withdrawer: string };
/** [unix seconds, SOL in (+) or out (-), signature] */
export type Flow = [number, number, string];
type Fund = { cursors: Record<string, string>; flows: Flow[] };

const previous = readJson<{ funds: Record<string, Fund> }>(OUT)?.funds ?? {};

/** Runs fn over items, n at a time. */
async function pool<T>(items: T[], n: number, fn: (x: T) => Promise<void>) {
  const queue = [...items];
  await Promise.all(Array.from({ length: n }, async () => {
    while (queue.length) await fn(queue.shift()!);
  }));
}

/** Signatures of an address newer than `until` (all of them when until is undefined), newest first. */
async function signatures(address: string, until?: string): Promise<Sig[]> {
  const out: Sig[] = [];
  let before: string | undefined;
  for (;;) {
    const page = await rpc<Sig[]>("getSignaturesForAddress", [address, { limit: 1000, ...(before ? { before } : {}), ...(until ? { until } : {}) }], 6 * 3_600_000);
    out.push(...page);
    if (page.length < 1000) return out;
    before = page[page.length - 1].signature;
  }
}

const getTx = (sig: string) => rpc<Tx>("getTransaction", [sig, { encoding: "jsonParsed", maxSupportedTransactionVersion: 0 }], YEAR);

/** The transaction's parsed instructions, inner ones after the instruction that made them. */
function instructions(tx: Tx): Ix[] {
  const inner = new Map((tx.meta.innerInstructions ?? []).map((x) => [x.index, x.instructions]));
  return tx.transaction.message.instructions.flatMap((ix, i) => [ix, ...(inner.get(i) ?? [])]);
}

const str = (v: unknown) => (typeof v === "string" ? v : undefined);

/**
 * Accounts the fund controls that this transaction shows: stake accounts one of its authorities signs for, and
 * accounts it creates. Returns true when it added any.
 */
function learn(tx: Tx, owned: Set<string>): boolean {
  const before = owned.size;
  for (const ix of instructions(tx)) {
    const t = ix.parsed?.type;
    const i = ix.parsed?.info ?? {};
    if (ix.program === "stake") {
      const authority = str(i.withdrawAuthority) ?? str(i.stakeAuthority) ?? str((i.authorized as Record<string, unknown> | undefined)?.withdrawer);
      if (authority && owned.has(authority)) for (const k of ["stakeAccount", "newSplitAccount", "destination", "source"]) if (t !== "withdraw" || k === "stakeAccount") str(i[k]) && owned.add(str(i[k])!);
    } else if (ix.program === "system" && (t === "createAccount" || t === "createAccountWithSeed") && str(i.owner) === STAKE_PROGRAM) {
      if (owned.has(str(i.source) ?? "") || owned.has(str(i.base) ?? "")) owned.add(str(i.newAccount)!);
    }
  }
  return owned.size > before;
}

/** SOL that crossed the fund's edge in this transaction: the summed balance change of every account it controls. */
function net(tx: Tx, owned: Set<string>): number {
  let lamports = 0;
  tx.transaction.message.accountKeys.forEach((k, i) => {
    if (owned.has(k.pubkey)) lamports += tx.meta.postBalances[i] - tx.meta.preBalances[i];
  });
  return lamports / 1e9;
}

const funds: Record<string, Fund> = {};
const report: string[] = [];
for (const f of readdirSync("data/registry/entities").sort()) {
  const reg = readJson<{ entity_id: string; kind: string; wallets: { address: string }[] }>(`data/registry/entities/${f}`)!;
  if (reg.kind !== "etf" || NOT_PRICED.has(reg.entity_id)) continue;
  const stakes = readJson<{ stake_accounts: Stake[] }>(`data/onchain/entities/${reg.entity_id}.json`)?.stake_accounts ?? [];
  const stakeSet = new Set(stakes.map((s) => s.address));
  // the wallets whose histories are read: authorities of its stake accounts and its custody wallets
  const wallets = [...new Set([...stakes.flatMap((s) => [s.staker, s.withdrawer]), ...reg.wallets.map((w) => w.address).filter((a) => !stakeSet.has(a))])].sort();
  const owned = new Set([...wallets, ...stakeSet, ...reg.wallets.map((w) => w.address)]);
  const old = previous[reg.entity_id];

  const sigs = new Map<string, number>();
  const cursors: Record<string, string> = {};
  await pool(wallets, 4, async (w) => {
    const list = await signatures(w, old?.cursors[w]);
    cursors[w] = list[0]?.signature ?? old?.cursors[w] ?? "";
    for (const s of list) if (!s.err && s.blockTime) sigs.set(s.signature, s.blockTime);
  });
  const fresh = [...sigs].sort((a, b) => a[1] - b[1]).map(([s]) => s);
  const txs = new Map<string, Tx>();
  let read = 0;
  await pool(fresh, 4, async (s) => {
    txs.set(s, await getTx(s));
    if (++read % 1000 === 0) console.log(`  ${reg.entity_id}: ${read}/${fresh.length} transactions`);
  });
  if (FETCH_ONLY) {
    console.log(`${reg.entity_id}: ${fresh.length} transactions read`);
    continue;
  }

  // accounts the fund controls: passes over its transactions until one adds none
  for (let more = true; more; ) {
    more = false;
    for (const s of fresh) if (learn(txs.get(s)!, owned)) more = true;
  }
  const flows: Flow[] = [...(old?.flows ?? [])];
  const seen = new Set(flows.map((x) => x[2]));
  for (const s of fresh) {
    if (seen.has(s)) continue;
    const sol = net(txs.get(s)!, owned);
    if (Math.abs(sol) >= MIN_SOL) flows.push([sigs.get(s)!, Math.round(sol * 1e4) / 1e4, s]);
  }
  flows.sort((a, b) => a[0] - b[0] || (a[2] < b[2] ? -1 : 1));
  funds[reg.entity_id] = { cursors: Object.fromEntries(Object.entries(cursors).filter(([, v]) => v).sort()), flows };
  const inSol = flows.filter((x) => x[1] > 0).reduce((a, x) => a + x[1], 0);
  const outSol = flows.filter((x) => x[1] < 0).reduce((a, x) => a - x[1], 0);
  report.push(`${reg.entity_id}: ${wallets.length} wallets, ${fresh.length} new transactions, ${owned.size} accounts; in ${Math.round(inSol)} SOL, out ${Math.round(outSol)} SOL`);
}
if (!FETCH_ONLY) {
  writeJson(OUT, { note: "Net SOL into (+) and out of (-) each ETF's addresses per transaction, from Solana mainnet. Moves inside a fund net to zero.", funds });
  console.log(report.join("\n"));
}
