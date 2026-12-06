// When SOL entered each ETF from outside, and when it left. Every transaction of a fund's keys (the withdraw authorities
// of its stake accounts, and its custody wallets) and of its hubs is reduced to the SOL that crossed the fund's edge: the
// balance change of all its addresses together. Moves between its own accounts add up to nothing; what comes in from
// outside is an arrival, what leaves is an outflow. A stake account handed over in kind counts with its balance.
// Writes data/onchain/arrivals.json; derive-underwater.ts prices it.
//
// Hubs: a fund can route its SOL through a stake account of its own that none of its current accounts name, such as an
// intake account that creations are paid into. A stake account that a fund account withdraws SOL to, and that withdraws
// SOL back into the fund, is such a hub: its history is read too, and its withdraw authority joins the keys.
//
// Staking rewards and MEV tips credit stake accounts without a transaction of the fund: they are not arrivals, and show
// up as the gap between arrivals and the SOL held now. So does SOL paid into a stake account straight from outside.
//
// Runs incrementally: it keeps the newest signature per address it reads and only reads newer ones.
// --fetch-only reads the chain into the disk cache without writing anything.
import { readdirSync } from "node:fs";
import { readJson, writeJson } from "./lib/io.ts";
import { STAKE_PROGRAM, rpc } from "./lib/solana.ts";

const OUT = "data/onchain/arrivals.json";
const MIN_SOL = 1; // smaller net changes are fees and rent
const NOT_PRICED = new Set(["grayscale-gsol"]); // a converted 2021 trust: its SOL predates the ETF
const MAX_HUB_SIGNATURES = 3_000; // an address with a longer history is not a fund's own hub
const YEAR = 365 * 86_400_000;
const FETCH_ONLY = process.argv.includes("--fetch-only");

type Sig = { signature: string; blockTime: number | null; err: unknown };
type Ix = { program?: string; programId: string; parsed?: { type: string; info: Record<string, unknown> } };
type Tx = {
  blockTime: number;
  transaction: { signatures: string[]; message: { accountKeys: { pubkey: string }[]; instructions: Ix[] } };
  meta: { err: unknown; preBalances: number[]; postBalances: number[]; innerInstructions?: { index: number; instructions: Ix[] }[] };
};
type Stake = { address: string; withdrawer: string };
/** [unix seconds, SOL in (+) or out (-), signature] */
export type Flow = [number, number, string];
type Fund = { cursors: Record<string, string>; keys: string[]; hubs: string[]; accounts: string[]; flows: Flow[] };

const previous = readJson<{ funds: Record<string, Partial<Fund>> }>(OUT)?.funds ?? {};

/** Runs fn over items, n at a time. */
async function pool<T>(items: T[], n: number, fn: (x: T) => Promise<void>) {
  const queue = [...items];
  await Promise.all(Array.from({ length: n }, async () => {
    while (queue.length) await fn(queue.shift()!);
  }));
}

/** Signatures of an address newer than `until` (all of them when until is undefined), newest first; stops past `cap`. */
async function signatures(address: string, until?: string, cap = Infinity): Promise<Sig[]> {
  const out: Sig[] = [];
  let before: string | undefined;
  for (;;) {
    const page = await rpc<Sig[]>("getSignaturesForAddress", [address, { limit: 1000, ...(before ? { before } : {}), ...(until ? { until } : {}) }], 6 * 3_600_000);
    out.push(...page);
    if (page.length < 1000 || out.length > cap) return out;
    before = page[page.length - 1].signature;
  }
}

const getTx = (sig: string) =>
  rpc<Tx>("getTransaction", [sig, { encoding: "jsonParsed", maxSupportedTransactionVersion: 0 }], YEAR).catch((err: Error) => {
    // a version 1 transaction: read it again allowing that version (version 0 stays the cache key for the rest)
    if (!/-32015/.test(err.message)) throw err;
    return rpc<Tx>("getTransaction", [sig, { encoding: "jsonParsed", maxSupportedTransactionVersion: 1 }], YEAR);
  });

/** The transaction's parsed instructions, inner ones after the instruction that made them. */
function instructions(tx: Tx): Ix[] {
  const inner = new Map((tx.meta.innerInstructions ?? []).map((x) => [x.index, x.instructions]));
  return tx.transaction.message.instructions.flatMap((ix, i) => [ix, ...(inner.get(i) ?? [])]);
}

const str = (v: unknown) => (typeof v === "string" ? v : undefined);
const stakeIxs = (tx: Tx) => instructions(tx).filter((ix) => ix.program === "stake" && ix.parsed);

/** A handover of a stake account's withdraw authority: [account, from, to]. */
function handover(ix: Ix): [string, string | undefined, string | undefined] | null {
  const i = ix.parsed?.info ?? {};
  if (ix.program !== "stake" || !str(ix.parsed?.type)?.startsWith("authorize") || i.authorityType !== "Withdrawer" || !str(i.stakeAccount)) return null;
  return [str(i.stakeAccount)!, str(i.authority) ?? str(i.authorityBase), str(i.newAuthority) ?? str(i.newAuthorized)];
}

/**
 * Accounts the fund controls that this transaction shows: stake accounts one of its keys acts on or is made withdrawer
 * of, and stake accounts it creates. Returns true when it added any.
 */
function learn(tx: Tx, keys: Set<string>, owned: Set<string>): boolean {
  const before = owned.size;
  for (const ix of instructions(tx)) {
    const t = ix.parsed?.type ?? "";
    const i = ix.parsed?.info ?? {};
    if (ix.program === "stake") {
      const hand = handover(ix);
      const w = str((i.authorized as Record<string, unknown> | undefined)?.withdrawer) ?? str(i.withdrawer);
      const signer = str(i.withdrawAuthority) ?? str(i.stakeAuthority);
      if (hand) {
        if (keys.has(hand[1] ?? "") || keys.has(hand[2] ?? "")) owned.add(hand[0]);
      } else if (t.startsWith("initialize")) {
        if (w && keys.has(w)) owned.add(str(i.stakeAccount)!);
      } else if (signer && keys.has(signer)) {
        for (const k of t === "withdraw" ? ["stakeAccount"] : ["stakeAccount", "newSplitAccount", "destination", "source"]) if (str(i[k])) owned.add(str(i[k])!);
      }
    } else if (ix.program === "system" && (t === "createAccount" || t === "createAccountWithSeed") && str(i.owner) === STAKE_PROGRAM) {
      if (owned.has(str(i.source) ?? "") || owned.has(str(i.base) ?? "")) owned.add(str(i.newAccount)!);
    }
  }
  return owned.size > before;
}

/**
 * SOL that crossed the fund's edge in this transaction: the summed balance change of every account it controls, plus a
 * stake account handed over in kind with its balance. Zero for a transaction with no system or stake instruction on the
 * fund's accounts, such as an MEV tip paid into a stake account.
 */
function net(tx: Tx, keys: Set<string>, owned: Set<string>): number {
  const all = instructions(tx);
  const touches = all.some((ix) => (ix.program === "system" || ix.program === "stake") && Object.values(ix.parsed?.info ?? {}).some((v) => typeof v === "string" && owned.has(v)));
  if (!touches) return 0;
  const keysOf = tx.transaction.message.accountKeys.map((k) => k.pubkey);
  let lamports = 0;
  keysOf.forEach((k, i) => {
    if (owned.has(k)) lamports += tx.meta.postBalances[i] - tx.meta.preBalances[i];
  });
  for (const ix of all) {
    const hand = handover(ix);
    if (!hand) continue;
    const [acct, from, to] = hand;
    const ours = (a?: string) => !!a && keys.has(a);
    if (ours(from) === ours(to)) continue;
    const balance = tx.meta.postBalances[keysOf.indexOf(acct)] ?? 0;
    lamports += ours(to) ? balance : -balance;
  }
  return lamports / 1e9;
}

/** A withdrawal from one of the fund's stake accounts to an address outside it: [destination, withdraw authority]. */
function withdrawalsOut(tx: Tx, keys: Set<string>, owned: Set<string>): string[] {
  return stakeIxs(tx)
    .filter((ix) => ix.parsed!.type === "withdraw" && keys.has(str(ix.parsed!.info.withdrawAuthority) ?? ""))
    .map((ix) => str(ix.parsed!.info.destination)!)
    .filter((d) => d && !owned.has(d));
}

/** The authorities a hub withdraws into the fund with, when this transaction shows one. */
function sendsBack(tx: Tx, hub: string, owned: Set<string>): string[] {
  return stakeIxs(tx)
    .filter((ix) => ix.parsed!.type === "withdraw" && ix.parsed!.info.stakeAccount === hub && owned.has(str(ix.parsed!.info.destination) ?? ""))
    .map((ix) => str(ix.parsed!.info.withdrawAuthority)!)
    .filter(Boolean);
}

const funds: Record<string, Fund> = {};
const report: string[] = [];
for (const f of readdirSync("data/registry/entities").sort()) {
  const reg = readJson<{ entity_id: string; kind: string; wallets: { address: string }[] }>(`data/registry/entities/${f}`)!;
  if (reg.kind !== "etf" || NOT_PRICED.has(reg.entity_id)) continue;
  const old = previous[reg.entity_id] ?? {};
  const stakes = readJson<{ stake_accounts: Stake[] }>(`data/onchain/entities/${reg.entity_id}.json`)?.stake_accounts ?? [];
  const current = new Set(stakes.map((s) => s.address));
  // keys: the withdraw authorities of its stake accounts and its custody wallets, and authorities of hubs found before
  const keys = new Set([...stakes.map((s) => s.withdrawer), ...reg.wallets.map((w) => w.address).filter((a) => !current.has(a)), ...(old.keys ?? [])]);
  const hubs = new Set(old.hubs ?? []);
  const owned = new Set([...keys, ...current, ...hubs, ...(old.accounts ?? [])]);
  const extraKeys = new Set(old.keys ?? []);

  const sigs = new Map<string, number>();
  const txs = new Map<string, Tx>();
  const cursors: Record<string, string> = {};
  /** Reads the new history of these addresses and the transactions in it. */
  const read = async (addresses: string[]) => {
    await pool(addresses, 4, async (a) => {
      const list = await signatures(a, old.cursors?.[a]);
      cursors[a] = list[0]?.signature ?? old.cursors?.[a] ?? "";
      for (const s of list) if (!s.err && s.blockTime) sigs.set(s.signature, s.blockTime);
    });
    const missing = [...sigs.keys()].filter((s) => !txs.has(s));
    await pool(missing, 4, async (s) => {
      txs.set(s, await getTx(s));
    });
  };
  const learnAll = () => {
    for (let more = true; more; ) {
      more = false;
      for (const tx of txs.values()) if (learn(tx, keys, owned)) more = true;
    }
  };

  await read([...keys, ...hubs]);
  learnAll();
  // hubs: stake accounts the fund withdraws SOL to that withdraw SOL back into it
  const checked = new Set<string>();
  for (;;) {
    const candidates = [...new Set([...txs.values()].flatMap((tx) => withdrawalsOut(tx, keys, owned)))].filter((d) => !checked.has(d));
    if (!candidates.length) break;
    const found: [string, string[]][] = [];
    for (const d of candidates) {
      checked.add(d);
      const all = await signatures(d, undefined, MAX_HUB_SIGNATURES);
      const list = all.filter((s) => !s.err);
      if (!list.length || all.length > MAX_HUB_SIGNATURES) continue;
      // only a stake account can be a hub, and its first transaction made it one
      const first = await getTx(list[list.length - 1].signature);
      const madeStake = instructions(first).some((ix) => {
        const i = ix.parsed?.info ?? {};
        return ix.program === "system" && str(i.owner) === STAKE_PROGRAM && (i.newAccount === d || i.account === d);
      });
      if (!madeStake) continue;
      const back = new Set<string>();
      await pool(list.map((s) => s.signature), 4, async (s) => {
        for (const a of sendsBack(await getTx(s), d, owned)) back.add(a);
      });
      if (back.size) found.push([d, [...back]]);
    }
    if (!found.length) break;
    for (const [d, authorities] of found) {
      hubs.add(d);
      owned.add(d);
      for (const a of authorities) if (!keys.has(a)) (keys.add(a), extraKeys.add(a), owned.add(a));
    }
    await read([...found.map(([d]) => d), ...[...extraKeys].filter((k) => !(k in cursors))]);
    learnAll();
  }
  if (FETCH_ONLY) {
    console.log(`${reg.entity_id}: ${txs.size} transactions read, ${hubs.size} hubs`);
    continue;
  }

  const flows: Flow[] = [...(old.flows ?? [])];
  const seen = new Set(flows.map((x) => x[2]));
  for (const [s, tx] of txs) {
    if (seen.has(s)) continue;
    const sol = net(tx, keys, owned);
    if (Math.abs(sol) >= MIN_SOL) flows.push([sigs.get(s)!, Math.round(sol * 1e4) / 1e4, s]);
  }
  flows.sort((a, b) => a[0] - b[0] || (a[2] < b[2] ? -1 : 1));
  const learned = [...owned].filter((a) => !keys.has(a) && !current.has(a) && !hubs.has(a));
  funds[reg.entity_id] = {
    cursors: Object.fromEntries(Object.entries(cursors).filter(([, v]) => v).sort()),
    keys: [...extraKeys].sort(),
    hubs: [...hubs].sort(),
    accounts: learned.sort(),
    flows,
  };
  const inSol = flows.filter((x) => x[1] > 0).reduce((a, x) => a + x[1], 0);
  const outSol = flows.filter((x) => x[1] < 0).reduce((a, x) => a - x[1], 0);
  report.push(`${reg.entity_id}: ${keys.size} keys, ${hubs.size} hubs, ${txs.size} new transactions, ${owned.size} accounts; in ${Math.round(inSol)} SOL, out ${Math.round(outSol)} SOL`);
}
if (!FETCH_ONLY) {
  writeJson(OUT, { note: "Net SOL into (+) and out of (-) each ETF's addresses per transaction, from Solana mainnet. Moves inside a fund net to zero.", funds });
  console.log(report.join("\n"));
}
