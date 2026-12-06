// Reads every registry wallet on Solana: native SOL, stake accounts listed directly,
// and stake accounts whose withdraw authority is a registry wallet. Compares the
// on-chain total with the holdings the entity discloses.
import { existsSync, readdirSync } from "node:fs";
import { ATTRIBUTION } from "./lib/coingecko.ts";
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
    for (const w of wallets.filter((x) => x.kind === "wallet")) {
      const mine = known.filter((s) => s.withdrawer === w.address).map((s) => s.address);
      for (const s of await stakeAccountsByWithdrawer(w.address, mine)) {
        if (!stakes.has(s.address)) stakes.set(s.address, { ...s, found_via: "withdraw_authority" });
      }
      for (const h of await lstByOwner(w.address)) lsts.set(h.token_account, h);
    }
    const lstList = [...lsts.values()].map((h) => {
      const rate = lstRates.rates.get(h.mint);
      return { ...h, sol_per_token: rate ? round(rate, 6) : null, sol: rate ? round(h.amount * rate) : null };
    });
    const lstSol = lstList.reduce((a, h) => a + (h.sol ?? 0), 0);
    for (const s of stakes.keys()) stakeOwners.set(s, (stakeOwners.get(s) ?? new Set()).add(e.entity_id));

    // 3. Totals. Stake accounts listed in the registry are not also counted as wallet balance.
    const walletLamports = wallets.filter((w) => w.kind === "wallet").reduce((a, w) => a + w.lamports, 0);
    const stakeList = [...stakes.values()];
    const stakeLamports = stakeList.reduce((a, s) => a + s.lamports, 0);
    const byValidator = new Map<string, number>();
    for (const s of stakeList) if (s.status === "active" && s.voter) byValidator.set(s.voter, (byValidator.get(s.voter) ?? 0) + s.delegated_lamports);
    const activeLamports = [...byValidator.values()].reduce((a, l) => a + l, 0);

    const totalSol = sol(walletLamports + stakeLamports) + lstSol;
    const d = disclosed.get(e.entity_id) ?? null;
    const kinds = wallets.reduce<Record<string, number>>((a, w) => ((a[w.kind] = (a[w.kind] ?? 0) + 1), a), {});
    const totals = {
      wallet_sol: round(sol(walletLamports)),
      stake_sol: round(sol(stakeLamports)),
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
      wallets: wallets.map((w) => ({ ...w, sol: round(sol(w.lamports)) })),
      stake_accounts: stakeList.sort((a, b) => b.lamports - a.lamports).map((s) => ({ ...s, sol: round(sol(s.lamports)) })),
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
}

await main();
