// When SOL entered each ETF from outside, and when it left. Every transaction of a fund's keys (the withdraw authorities
// of its stake accounts, and its custody wallets), of its stake accounts and of its hubs is reduced to the SOL that
// crossed the fund's edge: what the fund's addresses held after it, less what they held before. A stake account is the
// fund's from its creation for, or handover to, one of the fund's keys until it is handed to someone else, so SOL a
// stake account held before or after that does not count. Moves between the fund's own accounts add up to nothing; what
// comes in from outside is an arrival, what leaves is an outflow. Writes data/onchain/arrivals.json; derive-underwater.ts
// prices it.
//
// Hubs: a fund can route its SOL through a stake account of its own that none of its current accounts name, such as an
// intake account that creations are paid into. A stake account that a fund account withdraws SOL to, and that withdraws
// SOL back into the fund, is such a hub: its history is read too, and its withdraw authority joins the keys.
//
// Staking rewards and MEV tips credit stake accounts without a system or stake instruction: they are not arrivals, and
// show up as the gap between arrivals and the SOL held now.
//
// Runs incrementally. Keys are read from the newest signature seen. A stake account's history is read in full once,
// 1,000 transactions a call (getTransactionsForAddress), then again only from the last slot read: every run for a hub,
// and for another account when its balance moved by more than rewards do.
// --fetch-only reads the chain into the disk cache without writing anything.
import { readdirSync } from "node:fs";
import { readJson, writeJson } from "./lib/io.ts";
import { RpcUnavailableError, STAKE_PROGRAM, getParsedTransaction, rpc } from "./lib/solana.ts";

const OUT = "data/onchain/arrivals.json";
const MIN_SOL = 1; // smaller net changes are fees and rent
const NOT_PRICED = new Set(["grayscale-gsol"]); // a converted 2021 trust: its SOL predates the ETF
const MAX_HUB_SIGNATURES = 3_000; // an address with a longer history is not a fund's own hub
const MOVED = 0.002; // a stake account whose balance moved by more than this share since it was read is read again
const YEAR = 365 * 86_400_000;
const FETCH_ONLY = process.argv.includes("--fetch-only");

type Sig = { signature: string; slot: number; blockTime: number | null; err: unknown };
type Ix = { program?: string; programId: string; parsed?: { type: string; info: Record<string, unknown> } };
type Tx = {
  slot: number;
  transactionIndex?: number;
  blockTime: number;
  transaction: { signatures: string[]; message: { accountKeys: { pubkey: string }[]; instructions: Ix[] } };
  meta: { err: unknown; preBalances: number[]; postBalances: number[]; innerInstructions?: { index: number; instructions: Ix[] }[] };
};
type Stake = { address: string; withdrawer: string; sol: number };
/** [unix seconds, SOL in (+) or out (-), signature] */
export type Flow = [number, number, string];
type Fund = {
  /** key: the newest signature read */
  cursors: Record<string, string>;
  /** stake account: [the last slot read, the SOL it held then] */
  read: Record<string, [number, number]>;
  keys: string[];
  hubs: string[];
  accounts: string[];
  /** stake accounts handed to someone else */
  gone: string[];
  flows: Flow[];
};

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

const getTx = (sig: string) => getParsedTransaction<Tx>(sig, YEAR);

/** The transaction's parsed instructions, inner ones after the instruction that made them. */
function instructions(tx: Tx): Ix[] {
  const inner = new Map((tx.meta.innerInstructions ?? []).map((x) => [x.index, x.instructions]));
  return tx.transaction.message.instructions.flatMap((ix, i) => [ix, ...(inner.get(i) ?? [])]);
}

const str = (v: unknown) => (typeof v === "string" ? v : undefined);
const stakeIxs = (tx: Tx) => instructions(tx).filter((ix) => ix.program === "stake" && ix.parsed);
/** A system or stake instruction moves SOL; an MEV tip claim or a vote does not. */
const movesSol = (tx: Tx) => instructions(tx).some((ix) => ix.program === "system" || ix.program === "stake");

/**
 * The successful transactions of an address after slot `after` that have a system or stake instruction, oldest first,
 * and the newest slot read. An RPC with getTransactionsForAddress answers 1,000 a call; without it, signatures and
 * transactions are read one by one.
 */
async function history(address: string, after = 0): Promise<{ txs: Tx[]; last: number }> {
  const txs: Tx[] = [];
  let last = after;
  try {
    for (let token: string | undefined; ; ) {
      const page = await rpc<{ data: Tx[]; paginationToken?: string | null }>(
        "getTransactionsForAddress",
        [address, {
          transactionDetails: "full",
          encoding: "jsonParsed",
          maxSupportedTransactionVersion: 1,
          sortOrder: "asc",
          limit: 1000,
          filters: { status: "succeeded", ...(after ? { slot: { gt: after } } : {}) },
          ...(token ? { paginationToken: token } : {}),
        }],
        6 * 3_600_000,
      );
      for (const tx of page.data) {
        last = Math.max(last, tx.slot);
        if (movesSol(tx)) txs.push(tx);
      }
      if (page.data.length < 1000 || !page.paginationToken) return { txs, last };
      token = page.paginationToken;
    }
  } catch (err) {
    if (!(err instanceof RpcUnavailableError)) throw err;
    txs.length = 0;
    last = after;
    for (const s of (await signatures(address)).filter((s) => !s.err && s.slot > after).reverse()) {
      const tx = await getTx(s.signature);
      last = Math.max(last, tx.slot);
      if (movesSol(tx)) txs.push(tx);
    }
    return { txs, last };
  }
}

/** A handover of a stake account's withdraw authority: [account, from, to]. */
function handover(ix: Ix): [string, string | undefined, string | undefined] | null {
  const i = ix.parsed?.info ?? {};
  if (ix.program !== "stake" || !str(ix.parsed?.type)?.startsWith("authorize") || i.authorityType !== "Withdrawer" || !str(i.stakeAccount)) return null;
  return [str(i.stakeAccount)!, str(i.authority) ?? str(i.authorityBase), str(i.newAuthority) ?? str(i.newAuthorized)];
}

/** The withdraw authority a stake account is initialized with. */
const initialWithdrawer = (i: Record<string, unknown>) => str((i.authorized as Record<string, unknown> | undefined)?.withdrawer) ?? str(i.withdrawer);

/** A stake account this instruction makes the fund's: initialized for one of its keys, or handed over to one from outside. */
function joins(ix: Ix, keys: Set<string>): string | null {
  if (ix.program !== "stake") return null;
  const hand = handover(ix);
  if (hand) return keys.has(hand[2] ?? "") && !keys.has(hand[1] ?? "") ? hand[0] : null;
  const i = ix.parsed?.info ?? {};
  return ix.parsed?.type.startsWith("initialize") && keys.has(initialWithdrawer(i) ?? "") ? (str(i.stakeAccount) ?? null) : null;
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
      const w = initialWithdrawer(i);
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

/** A withdrawal by one of the fund's keys to an address outside the fund. */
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
  const balance = new Map(stakes.map((s) => [s.address, s.sol]));
  // keys: the withdraw authorities of its stake accounts and its custody wallets, and authorities of hubs found before
  const keys = new Set([...stakes.map((s) => s.withdrawer), ...reg.wallets.map((w) => w.address).filter((a) => !current.has(a)), ...(old.keys ?? [])]);
  const hubs = new Set(old.hubs ?? []);
  const owned = new Set([...keys, ...current, ...hubs, ...(old.accounts ?? [])]);
  const extraKeys = new Set(old.keys ?? []);
  const gone = new Set(old.gone ?? []);
  const read: Record<string, [number, number]> = { ...(old.read ?? {}) };

  const txs = new Map<string, Tx>();
  const cursors: Record<string, string> = {};
  const done = new Set<string>(); // addresses read in this run
  let histories = 0;
  /** Reads the new history of keys: signatures newer than the cursor, then each transaction. */
  const readKeys = async (list: string[]) => {
    const fresh = new Set<string>();
    await pool(list.filter((a) => !done.has(a)), 4, async (a) => {
      done.add(a);
      const sigs = await signatures(a, old.cursors?.[a]);
      cursors[a] = sigs[0]?.signature ?? old.cursors?.[a] ?? "";
      for (const s of sigs) if (!s.err && s.blockTime && !txs.has(s.signature)) fresh.add(s.signature);
    });
    await pool([...fresh], 4, async (s) => {
      txs.set(s, await getTx(s));
    });
  };
  /** Reads stake accounts' histories: in full the first time, then from the last slot read when due. */
  const readAccounts = async (list: string[]) => {
    await pool(list.filter((a) => !done.has(a)), 4, async (a) => {
      done.add(a);
      const prev = read[a];
      const now = balance.get(a);
      const due = !prev || hubs.has(a) || (now !== undefined && Math.abs(now - prev[1]) > Math.max(MIN_SOL, prev[1] * MOVED));
      if (!due) return;
      const h = await history(a, prev?.[0] ?? 0);
      for (const tx of h.txs) txs.set(tx.transaction.signatures[0], tx);
      read[a] = [h.last, now ?? 0];
      histories++;
    });
  };
  const learnAll = () => {
    for (let more = true; more; ) {
      more = false;
      for (const tx of txs.values()) if (learn(tx, keys, owned)) more = true;
    }
  };

  await readKeys([...keys]);
  const checked = new Set<string>();
  for (;;) {
    learnAll();
    const accounts = [...owned].filter((a) => !keys.has(a) && !done.has(a));
    if (accounts.length) {
      await readAccounts(accounts);
      continue;
    }
    // hubs: stake accounts the fund withdraws SOL to that withdraw SOL back into it
    const candidates = [...new Set([...txs.values()].flatMap((tx) => withdrawalsOut(tx, keys, owned)))].filter((d) => !checked.has(d));
    if (!candidates.length) break;
    const found: string[] = [];
    for (const d of candidates) {
      checked.add(d);
      const all = await signatures(d, undefined, MAX_HUB_SIGNATURES);
      if (!all.some((s) => !s.err) || all.length > MAX_HUB_SIGNATURES) continue;
      const h = await history(d);
      // only a stake account can be a hub, and its first transaction made it one
      const first = h.txs[0];
      const madeStake = !!first && instructions(first).some((ix) => {
        const i = ix.parsed?.info ?? {};
        return ix.program === "system" && str(i.owner) === STAKE_PROGRAM && (i.newAccount === d || i.account === d);
      });
      const back = new Set(madeStake ? h.txs.flatMap((tx) => sendsBack(tx, d, owned)) : []);
      if (!back.size) continue;
      found.push(d);
      hubs.add(d);
      owned.add(d);
      done.add(d);
      read[d] = [h.last, 0];
      histories++;
      for (const tx of h.txs) txs.set(tx.transaction.signatures[0], tx);
      for (const a of back) if (!keys.has(a)) (keys.add(a), extraKeys.add(a), owned.add(a));
    }
    if (!found.length) continue;
    await readKeys([...extraKeys]);
  }
  if (FETCH_ONLY) {
    console.log(`${reg.entity_id}: ${txs.size} transactions read, ${histories} account histories, ${hubs.size} hubs`);
    continue;
  }

  // Replay the transactions in order, tracking which stake accounts are the fund's before and after each.
  const sorted = [...txs.entries()].sort(([, a], [, b]) => a.slot - b.slot || (a.transactionIndex ?? 0) - (b.transactionIndex ?? 0));
  const joined = new Set(sorted.flatMap(([, tx]) => instructions(tx).flatMap((ix) => joins(ix, keys) ?? [])));
  const state = new Map<string, boolean>();
  const ours = (a: string) => keys.has(a) || hubs.has(a) || (owned.has(a) && (state.get(a) ?? (!joined.has(a) && !gone.has(a))));
  const flows: Flow[] = [...(old.flows ?? [])];
  const seen = new Set(flows.map((x) => x[2]));
  for (const [s, tx] of sorted) {
    const addrs = tx.transaction.message.accountKeys.map((k) => k.pubkey);
    const before = addrs.map(ours);
    for (const ix of instructions(tx)) {
      const hand = handover(ix);
      if (hand && owned.has(hand[0])) state.set(hand[0], keys.has(hand[2] ?? ""));
      const j = joins(ix, keys);
      if (j) state.set(j, true);
    }
    if (seen.has(s)) continue;
    const touches = instructions(tx).some((ix) => (ix.program === "system" || ix.program === "stake") && Object.values(ix.parsed?.info ?? {}).some((v) => typeof v === "string" && owned.has(v)));
    if (!touches) continue;
    let lamports = 0;
    addrs.forEach((a, i) => {
      lamports += (ours(a) ? tx.meta.postBalances[i] : 0) - (before[i] ? tx.meta.preBalances[i] : 0);
    });
    if (Math.abs(lamports / 1e9) >= MIN_SOL) flows.push([tx.blockTime, Math.round(lamports / 1e5) / 1e4, s]);
  }
  flows.sort((a, b) => a[0] - b[0] || (a[2] < b[2] ? -1 : 1));
  for (const [a, v] of state) {
    if (v) gone.delete(a);
    else if (!current.has(a)) gone.add(a);
  }
  const learned = [...owned].filter((a) => !keys.has(a) && !current.has(a) && !hubs.has(a));
  funds[reg.entity_id] = {
    cursors: Object.fromEntries(Object.entries(cursors).filter(([, v]) => v).sort()),
    read: Object.fromEntries(Object.entries(read).sort()),
    keys: [...extraKeys].sort(),
    hubs: [...hubs].sort(),
    accounts: learned.sort(),
    gone: [...gone].sort(),
    flows,
  };
  const inSol = flows.filter((x) => x[1] > 0).reduce((a, x) => a + x[1], 0);
  const outSol = flows.filter((x) => x[1] < 0).reduce((a, x) => a - x[1], 0);
  report.push(`${reg.entity_id}: ${keys.size} keys, ${hubs.size} hubs, ${histories} account histories, ${txs.size} transactions, ${owned.size} addresses; in ${Math.round(inSol)} SOL, out ${Math.round(outSol)} SOL`);
  console.error(report.at(-1));
}
if (!FETCH_ONLY) {
  writeJson(OUT, { note: "Net SOL into (+) and out of (-) each ETF's addresses per transaction, from Solana mainnet. Moves inside a fund net to zero.", funds });
  console.log(report.join("\n"));
}
