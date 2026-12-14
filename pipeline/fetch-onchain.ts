// Reads every registry wallet on Solana: native SOL, stake accounts listed directly,
// and stake accounts whose withdraw authority is a registry wallet. Compares the
// on-chain total with the holdings the entity discloses.
//
// Coingecko first: a wallet's native SOL and liquid staking tokens come from Coingecko's on-chain wallet balances API,
// read right after Solana RPC reads the same wallet. RPC is the check: when Coingecko has no reading, or the two differ
// by more than rounding, the RPC reading counts for that wallet and asset, and the difference goes to data/status.json.
// Stake accounts the same way: RPC finds them (by withdraw authority) and reads their stake state, Coingecko's wallet
// balances API reads their SOL, and the RPC balance is the check. A Coingecko reading that is missing, late or different
// leaves the RPC reading in place, so the step never fails on Coingecko.
import { existsSync, readdirSync } from "node:fs";
import { ATTRIBUTION, cg, coingeckoPlan } from "./lib/coingecko.ts";
import { stepNote } from "./lib/step-notes.ts";
import { isoDay, readJson, writeJson } from "./lib/io.ts";
import { LST_MINTS, type LstHolding, lstByOwner, lstFromParsed, lstSolRates } from "./lib/lst.ts";
import type { RegistryEntity } from "./lib/registry.ts";
import {
  LAMPORTS_PER_SOL,
  STAKE_PROGRAM,
  SYSTEM_PROGRAM,
  type StakeInfo,
  getAccounts,
  parseStake,
  rpcCalls,
  stakeAccountsByWithdrawer,
} from "./lib/solana.ts";

const OUT = "data/onchain";
const REG = "data/registry/entities";
const TOKEN_PROGRAMS = new Set(["TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA", "TokenzQdBNbLqP5VEhdkAS6EPFLC1PHnBqCXEpPxuEb"]);

type AddressKind = "wallet" | "stake_account" | "token_account" | "program_owned" | "not_found";
type WalletRow = { address: string; kind: AddressKind; owner_program: string | null; lamports: number };
type StakeRow = StakeInfo & { found_via: "registry" | "withdraw_authority" };
type Disclosed = { sol_held: number; as_of: string; source_url: string; source: string };

const sol = (lamports: number) => lamports / LAMPORTS_PER_SOL;
const round = (x: number, d = 4) => Math.round(x * 10 ** d) / 10 ** d;

// Two readings of the same wallet agree when they differ by no more than rounding.
const AGREE_SOL = 0.01;
const AGREE_TOKEN = 0.000001;
const CG_TTL = 30 * 60_000;
type Source = "coingecko" | "rpc";
type CgWallet = { sol: number; tokens: Map<string, number>; at: string };
type Balance = { token_type: string; address: string; balance: string | null; balance_raw: string; decimals: number };

let cgOff: string | null = coingeckoPlan === "demo" ? "Coingecko wallet balances need a paid plan" : null;
// one time budget for every Coingecko reading of the step, wallets and stake accounts together: after it none is asked,
// which leaves their RPC reading, so a slow day at Coingecko cannot stop the step at its time limit
const CG_BUDGET_MS = 12 * 60_000;
const cgUntil = Date.now() + CG_BUDGET_MS;
const cgLeft = () => Date.now() < cgUntil;
async function cgWallet(address: string): Promise<CgWallet | null> {
  if (cgOff || !cgLeft()) return null;
  try {
    const { body, fetched_at } = await cg<{ data: { attributes: { balances: Balance[] } } }>(`/onchain/wallets/${address}/balances`, { networks: "solana" }, CG_TTL);
    const out: CgWallet = { sol: 0, tokens: new Map(), at: fetched_at };
    for (const b of body.data.attributes.balances) {
      const amount = b.balance != null ? Number(b.balance) : Number(b.balance_raw) / 10 ** b.decimals;
      if (!Number.isFinite(amount)) continue;
      if (b.token_type === "native") out.sol += amount;
      else if (LST_MINTS[b.address]) out.tokens.set(b.address, (out.tokens.get(b.address) ?? 0) + amount); // unrelated tokens never count
    }
    return out;
  } catch (err) {
    if (/\b40[13]\b/.test((err as Error).message)) cgOff = "Coingecko wallet balances are not in this API plan";
    return null;
  }
}
/** A stake account's SOL from Coingecko's wallet balances API (the native balance only), or null. */
async function cgStakeSol(address: string): Promise<{ sol: number; at: string } | null> {
  if (cgOff || !cgLeft()) return null;
  try {
    const { body, fetched_at } = await cg<{ data: { attributes: { balances: Balance[] } } }>(`/onchain/wallets/${address}/balances`, { networks: "solana" }, CG_TTL);
    let n = 0;
    for (const b of body.data.attributes.balances) if (b.token_type === "native") n += b.balance != null ? Number(b.balance) : Number(b.balance_raw) / 10 ** b.decimals;
    return Number.isFinite(n) ? { sol: n, at: fetched_at } : null;
  } catch (err) {
    if (/\b40[13]\b/.test((err as Error).message)) cgOff = "Coingecko wallet balances are not in this API plan";
    return null;
  }
}
// stake accounts are many: a few at a time
const CG_STAKE_WORKERS = 6;
const stakeCount = { read: 0, agree: 0, accounts: 0 };
const differences: { entity: string; address: string; asset: string; rpc: number; coingecko: number }[] = [];
type Reading = {
  source: Source;
  reason: string | null;
  sol: number;
  rpc_sol: number;
  coingecko_sol: number | null;
  coingecko_at: string | null;
  lst_source: Record<string, Source>;
  rpc_total: number;
  coingecko_total: number | null;
};
const allReadings = new Map<string, { id: string; reading: Reading }>();

function kindOf(owner: string | undefined): AddressKind {
  if (!owner) return "not_found";
  if (owner === SYSTEM_PROGRAM) return "wallet";
  if (owner === STAKE_PROGRAM) return "stake_account";
  if (TOKEN_PROGRAMS.has(owner)) return "token_account";
  return "program_owned";
}

function disclosedHoldings(): Map<string, Disclosed> {
  const map = new Map<string, Disclosed>();
  type Fund = { registry_id: string | null; sol_held?: number; as_of?: string; source_url?: string; method: string };
  for (const f of readJson<{ funds: Fund[] }>("data/etf/holdings.json")?.funds ?? []) {
    if (f.registry_id && f.sol_held && f.as_of) {
      map.set(f.registry_id, { sol_held: f.sol_held, as_of: f.as_of, source_url: f.source_url ?? "", source: `issuer (${f.method})` });
    }
  }
  return map;
}

async function main(): Promise<void> {
  const entities = existsSync(REG)
    ? readdirSync(REG).filter((f) => f.endsWith(".json")).map((f) => readJson<RegistryEntity>(`${REG}/${f}`)!)
    : [];
  const all = [...new Set(entities.flatMap((e) => e.wallets.map((w) => w.address)))];
  console.log(`Registry: ${entities.length} entities, ${all.length} addresses`);

  // 1. What is each registry address on-chain?
  const { slot, accounts } = await getAccounts(all);
  const byAddress = new Map(all.map((a, i) => [a, accounts[i]]));
  const fetchedAt = new Date().toISOString();
  const day = isoDay(Date.now());
  const disclosed = disclosedHoldings();
  const lstRates = await lstSolRates(Object.keys(LST_MINTS));
  const stakeOwners = new Map<string, Set<string>>();
  const summary = [];

  for (const e of entities) {
    const wallets: WalletRow[] = [];
    const stakes = new Map<string, StakeRow>();
    const lsts = new Map<string, LstHolding>();

    for (const w of e.wallets) {
      const acc = byAddress.get(w.address) ?? null;
      const kind = kindOf(acc?.owner);
      wallets.push({ address: w.address, kind, owner_program: acc?.owner ?? null, lamports: acc?.lamports ?? 0 });
      if (kind === "stake_account" && acc) {
        const s = parseStake(w.address, acc);
        if (s) stakes.set(s.address, { ...s, found_via: "registry" });
      }
      if (kind === "token_account" && acc && !Array.isArray(acc.data) && acc.data.parsed?.type === "account") {
        const h = lstFromParsed(w.address, acc.data.parsed.info as Parameters<typeof lstFromParsed>[1]);
        if (h) lsts.set(h.token_account, h);
      }
    }

    // 2. Stake accounts and LSTs controlled by a registry wallet. The last snapshot's accounts are the
    // fallback when no RPC serves getProgramAccounts.
    const known = readJson<{ stake_accounts?: { address: string; withdrawer: string }[] }>(`${OUT}/entities/${e.entity_id}.json`)?.stake_accounts ?? [];
    const readings = new Map<string, Reading>();
    for (const w of wallets.filter((x) => x.kind === "wallet")) {
      const mine = known.filter((s) => s.withdrawer === w.address).map((s) => s.address);
      for (const s of await stakeAccountsByWithdrawer(w.address, mine)) {
        if (!stakes.has(s.address)) stakes.set(s.address, { ...s, found_via: "withdraw_authority" });
      }
      const own = await lstByOwner(w.address);
      for (const h of own) lsts.set(h.token_account, h);

      // the Coingecko reading of the same wallet, right after RPC read it
      const c = await cgWallet(w.address);
      const rpcSol = sol(w.lamports);
      const solAgrees = c !== null && Math.abs(c.sol - rpcSol) <= AGREE_SOL;
      if (c && !solAgrees) differences.push({ entity: e.entity_id, address: w.address, asset: "SOL", rpc: round(rpcSol), coingecko: round(c.sol) });
      const lstSource: Record<string, Source> = {};
      for (const mint of new Set([...own.map((h) => h.mint), ...(c?.tokens.keys() ?? [])])) {
        const mineOfMint = own.filter((h) => h.mint === mint);
        const r = mineOfMint.reduce((a, h) => a + h.amount, 0);
        const g = c?.tokens.get(mint) ?? 0;
        const agrees = c !== null && Math.abs(g - r) <= AGREE_TOKEN;
        if (c && !agrees) differences.push({ entity: e.entity_id, address: w.address, asset: LST_MINTS[mint] ?? mint, rpc: r, coingecko: g });
        lstSource[mint] = agrees ? "coingecko" : "rpc";
        if (agrees && mineOfMint.length === 1) lsts.set(mineOfMint[0].token_account, { ...mineOfMint[0], amount: g });
      }
      const lstValue = (amounts: [string, number][]) => amounts.reduce((a, [mint, n]) => a + n * (lstRates.rates.get(mint) ?? 0), 0);
      readings.set(w.address, {
        source: solAgrees ? "coingecko" : "rpc",
        reason: solAgrees ? null : c ? `differs from Coingecko by ${round(c.sol - rpcSol)} SOL` : (cgOff ?? "no Coingecko reading"),
        sol: solAgrees ? c!.sol : rpcSol,
        rpc_sol: rpcSol,
        coingecko_sol: c?.sol ?? null,
        coingecko_at: c?.at ?? null,
        lst_source: lstSource,
        // native SOL plus LSTs in SOL on each side, for the reading check on holder pages
        rpc_total: rpcSol + lstValue(own.map((h) => [h.mint, h.amount])),
        coingecko_total: c ? c.sol + lstValue([...c.tokens.entries()]) : null,
      });
      allReadings.set(w.address, { id: e.entity_id, reading: readings.get(w.address)! });
    }
    const lstList = [...lsts.values()].map((h) => {
      const rate = lstRates.rates.get(h.mint);
      const source = readings.get(h.owner)?.lst_source[h.mint] ?? "rpc";
      return { ...h, sol_per_token: rate ? round(rate, 6) : null, sol: rate ? round(h.amount * rate) : null, source };
    });
    const lstSol = lstList.reduce((a, h) => a + (h.sol ?? 0), 0);
    for (const s of stakes.keys()) stakeOwners.set(s, (stakeOwners.get(s) ?? new Set()).add(e.entity_id));

    // 3. Each stake account's SOL from Coingecko, checked by the RPC balance read with its stake state.
    const stakeList = [...stakes.values()];
    const stakeRead = new Map<string, { sol: number; source: Source; cg: number | null }>();
    const queue = [...stakeList];
    await Promise.all(
      Array.from({ length: CG_STAKE_WORKERS }, async () => {
        for (let s = queue.shift(); s; s = queue.shift()) {
          const rpcSol = sol(s.lamports);
          const c = await cgStakeSol(s.address);
          const agrees = c !== null && Math.abs(c.sol - rpcSol) <= AGREE_SOL;
          if (c) stakeCount.read++;
          if (agrees) stakeCount.agree++;
          else if (c) differences.push({ entity: e.entity_id, address: s.address, asset: "SOL in stake account", rpc: round(rpcSol), coingecko: round(c.sol) });
          stakeRead.set(s.address, { sol: agrees ? c!.sol : rpcSol, source: agrees ? "coingecko" : "rpc", cg: c ? c.sol : null });
        }
      }),
    );
    stakeCount.accounts += stakeList.length;

    // 4. Totals. Stake accounts listed in the registry are not also counted as wallet balance.
    const walletSol = wallets.filter((w) => w.kind === "wallet").reduce((a, w) => a + (readings.get(w.address)?.sol ?? sol(w.lamports)), 0);
    const stakeSolRead = stakeList.reduce((a, s) => a + (stakeRead.get(s.address)?.sol ?? sol(s.lamports)), 0);
    const byValidator = new Map<string, number>();
    for (const s of stakeList) if (s.status === "active" && s.voter) byValidator.set(s.voter, (byValidator.get(s.voter) ?? 0) + s.delegated_lamports);
    const activeLamports = [...byValidator.values()].reduce((a, l) => a + l, 0);

    const totalSol = walletSol + stakeSolRead + lstSol;
    const d = disclosed.get(e.entity_id) ?? null;
    const kinds = wallets.reduce<Record<string, number>>((a, w) => ((a[w.kind] = (a[w.kind] ?? 0) + 1), a), {});
    const totals = {
      wallet_sol: round(walletSol),
      stake_sol: round(stakeSolRead),
      lst_sol: round(lstSol),
      lst_unvalued: lstList.filter((h) => h.sol === null).map((h) => `${h.amount} ${h.symbol}`),
      total_sol: round(totalSol),
      active_stake_sol: round(sol(activeLamports)),
      staked_share: totalSol ? round(sol(activeLamports) / totalSol) : 0,
      stake_accounts: stakeList.length,
      stake_accounts_via_authority: stakeList.filter((s) => s.found_via === "withdraw_authority").length,
    };
    const comparison = d ? { disclosed_sol: d.sol_held, disclosed_as_of: d.as_of, disclosed_source: d.source_url, coverage: round(totalSol / d.sol_held) } : null;

    writeJson(`${OUT}/entities/${e.entity_id}.json`, {
      entity_id: e.entity_id,
      name: e.name,
      slot,
      fetched_at: fetchedAt,
      address_kinds: kinds,
      totals,
      comparison,
      validators: [...byValidator.entries()].sort((a, b) => b[1] - a[1]).map(([voter, l]) => ({ voter, delegated_sol: round(sol(l)) })),
      wallets: wallets.map((w) => {
        const r = readings.get(w.address);
        return { ...w, sol: round(r?.sol ?? sol(w.lamports)), ...(r ? { reading: { source: r.source, reason: r.reason, rpc_sol: round(r.rpc_sol), coingecko_sol: r.coingecko_sol === null ? null : round(r.coingecko_sol), rpc_at: fetchedAt, coingecko_at: r.coingecko_at } } : {}) };
      }),
      stake_accounts: stakeList.sort((a, b) => b.lamports - a.lamports).map((s) => {
        const r = stakeRead.get(s.address);
        return { ...s, sol: round(r?.sol ?? sol(s.lamports)), source: r?.source ?? "rpc", coingecko_sol: r?.cg === null || r?.cg === undefined ? null : round(r.cg) };
      }),
      lst_holdings: lstList,
      lst_valuation: lstList.length ? { attribution: ATTRIBUTION, method: "LST USD price / SOL USD price, or SOL per token in the stake pool", source: lstRates.source, fetched_at: lstRates.fetched_at } : null,
    });

    const histFile = `${OUT}/history/${e.entity_id}.json`;
    const hist = readJson<{ points: { date: string; total_sol: number; slot: number }[] }>(histFile)?.points ?? [];
    writeJson(histFile, { entity_id: e.entity_id, points: [...hist.filter((p) => p.date !== day), { date: day, total_sol: totals.total_sol, slot }].sort((a, b) => a.date.localeCompare(b.date)) });

    summary.push({ entity_id: e.entity_id, name: e.name, kind: e.kind, ticker: e.ticker, ...totals, address_kinds: kinds, comparison });
    const cov = comparison ? `${(comparison.coverage * 100).toFixed(1)}% of ${Math.round(comparison.disclosed_sol).toLocaleString("en-US")}` : "no disclosure";
    console.log(`${e.entity_id.padEnd(20)} ${Math.round(totalSol).toLocaleString("en-US").padStart(11)} SOL  stake ${String(totals.stake_accounts).padStart(4)} (${totals.stake_accounts_via_authority} via authority)  ${cov}  ${JSON.stringify(kinds)}`);
  }

  const shared = [...stakeOwners.entries()].filter(([, ids]) => ids.size > 1).map(([address, ids]) => ({ address, entities: [...ids] }));
  writeJson(`${OUT}/summary.json`, {
    note: "On-chain SOL held by registry wallets and the stake accounts they control, compared with disclosed holdings. A gap means not yet verified on-chain, not a finding about the entity.",
    slot,
    fetched_at: fetchedAt,
    shared_stake_accounts: shared,
    entities: summary,
  });
  console.log(`Slot ${slot}. RPC calls: ${rpcCalls()}. Stake accounts claimed by more than one entity: ${shared.length}.`);

  // Both readings per wallet, for the holder pages and the verify feed.
  const both = [...allReadings].map(([address, { id, reading: r }]) => {
    const agrees = r.source === "coingecko" && Object.values(r.lst_source).every((s) => s === "coingecko");
    return [address, { id, rpc: round(r.rpc_total), cg: r.coingecko_total === null ? null : round(r.coingecko_total), rpc_at: fetchedAt, cg_at: r.coingecko_at, used: r.source, agrees }] as const;
  });
  const read = both.filter(([, w]) => w.cg !== null);
  const agree = read.filter(([, w]) => w.agrees).length;
  writeJson("data/coingecko/solana-wallets.json", {
    fetched_at: fetchedAt,
    attribution: ATTRIBUTION,
    source: "/onchain/wallets/{address}/balances?networks=solana",
    note: "Coingecko reading of each wallet (native SOL plus liquid staking tokens) and of each stake account (its SOL), checked by Solana RPC. The Coingecko reading counts when the two agree within rounding; otherwise the RPC reading counts. RPC finds the stake accounts and reads their stake state.",
    agree_within_sol: AGREE_SOL,
    summary: { wallets: both.length, read: read.length, agree, differ: read.length - agree, stake_accounts: stakeCount.accounts, stake_read: stakeCount.read, stake_agree: stakeCount.agree, ...(cgOff ? { skipped: cgOff } : {}) },
    wallets: Object.fromEntries(both),
  });
  stepNote("coingecko_wallets", cgOff ? `skipped: ${cgOff}` : { wallets: both.length, read: read.length, agree, stake_accounts: stakeCount.accounts, stake_read: stakeCount.read, stake_agree: stakeCount.agree, ...(cgLeft() ? {} : { budget_used: true }) });
  if (differences.length) stepNote("reading_differences", differences.slice(0, 50));
  console.log(`${both.length} Solana wallets: Coingecko read ${read.length}, ${agree} agree with RPC${cgOff ? ` (${cgOff})` : ""}. ${stakeCount.accounts} stake accounts: Coingecko read ${stakeCount.read}, ${stakeCount.agree} agree.`);
  for (const d of differences) console.log(`  ${d.entity} ${d.address} ${d.asset}: RPC ${d.rpc}, Coingecko ${d.coingecko}`);
}

await main();
