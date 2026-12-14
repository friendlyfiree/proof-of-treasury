import "server-only";
import { shortAddress, shortName } from "./format";
import { type LeftSince, type Status, atLeast, isOld, statusOf } from "./status";
import { coinLogo, logoOf, rowLogo, validatorLogo } from "./logos";
import type { Transfer, TransferEntity } from "./transfers";
import type { CreditKind } from "@/components/cg";
import { type Aliases, type NewsItem, aboutSolanaFunds, namesHolder, pick } from "./news";
import { existsSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";

// Reads the JSON the pipeline writes to data/. Runs at build time only.
const DATA = join(process.cwd(), "data");

const cache = new Map<string, { mtime: number; value: unknown }>();

/** Parsed JSON from data/, cached until the file changes. Treat the result as read-only. */
export function read<T>(rel: string): T | null {
  const p = join(DATA, rel);
  if (!existsSync(p)) return null;
  const mtime = statSync(p).mtimeMs;
  const hit = cache.get(p);
  if (hit && hit.mtime === mtime) return hit.value as T;
  const value = JSON.parse(readFileSync(p, "utf8").replace(/^﻿/, "")) as T;
  cache.set(p, { mtime, value });
  return value;
}

// ---------- raw file shapes ----------

type TreasuryFile = {
  fetched_at: string;
  companies: {
    name: string;
    symbol: string;
    country: string;
    total_holdings: number;
    total_current_value_usd: number;
    entity_id: string | null;
  }[];
};

export type CompanyTx = {
  day: string;
  source_url: string;
  type: string;
  holding_net_change: number;
  holding_balance: number;
  value_usd: number | null;
  value_usd_source: "coingecko_transaction_history" | "computed_sol_daily_price" | "computed_sol_daily_price_cg_off" | null;
  /** Coingecko's own value, kept when it was replaced by the day's price */
  coingecko_value_usd?: number;
};

type CompanyFile = {
  entity_id: string;
  name: string;
  symbol: string;
  country: string;
  fetched_at: string;
  profile: {
    website_url?: string;
    m_nav?: number | null;
    holdings?: { coin_id: string; amount: number; average_entry_value_usd: number; total_entry_value_usd: number; current_value_usd: number }[];
  };
  transactions: CompanyTx[];
  holding_chart: { holdings: [number, number][] };
};

type EtfFund = {
  ticker: string;
  registry_id: string | null;
  name: string;
  issuer: string;
  listing: string;
  page_url: string;
  method: "21shares_api" | "bitwise_page" | "issuer_page" | "manual";
  as_of?: string;
  sol_held?: number;
  sol_per_share?: number | null;
  status: "ok" | "stale" | "no_data";
};

type OnchainSummaryEntity = {
  entity_id: string;
  name: string;
  kind: "etf" | "treasury_company" | "government";
  ticker: string | null;
  wallet_sol: number;
  stake_sol: number;
  lst_sol: number;
  total_sol: number;
  active_stake_sol: number;
  staked_share: number;
  stake_accounts: number;
  stake_accounts_via_authority: number;
  address_kinds: Record<string, number>;
};

type OnchainSummary = { slot: number; fetched_at: string; entities: OnchainSummaryEntity[] };

type OnchainTotals = Pick<OnchainSummaryEntity, "wallet_sol" | "stake_sol" | "lst_sol" | "total_sol" | "active_stake_sol" | "staked_share" | "stake_accounts_via_authority">;

export type OnchainEntity = OnchainTotals & {
  entity_id: string;
  name: string;
  address_kinds: Record<string, number>;
  stake_account_count: number;
  slot: number;
  fetched_at: string;
  validators: { voter: string; delegated_sol: number }[];
  /** reading: which reading counts for a wallet (Coingecko, checked by RPC), with both values; absent in older snapshots */
  wallets: { address: string; kind: string; sol: number; reading?: WalletReading }[];
  /** source: which reading of its SOL counts (Coingecko, checked by RPC); absent in older snapshots */
  stake_accounts: { address: string; sol: number; voter: string | null; status: string; withdrawer: string; found_via: string; source?: "coingecko" | "rpc" }[];
  lst_holdings?: { token_account: string; owner: string; mint: string; symbol: string; amount: number; sol_per_token: number | null; sol: number | null; source?: "coingecko" | "rpc" }[];
  lst_valuation?: { fetched_at: string } | null;
};

export type WalletReading = {
  source: "coingecko" | "rpc";
  reason: string | null;
  rpc_sol: number;
  coingecko_sol: number | null;
  rpc_at: string;
  coingecko_at: string | null;
};

export type RegistryEntity = {
  entity_id: string;
  name: string;
  kind: "etf" | "treasury_company" | "government";
  ticker: string | null;
  wallets: {
    address: string;
    role: string;
    label_status: "manual_verified" | "algorithm_found";
    confidence: number;
    evidence: { type: string; description: string; url?: string }[];
    added: string;
  }[];
};

// ---------- public model ----------

export type Disclosure = {
  sol: number;
  as_of: string;
  source_url: string;
  source_label: string;
};

export type Row = {
  id: string;
  kind: "etf" | "company";
  name: string;
  ticker: string | null;
  issuer: string | null;
  country: string | null;
  disclosed: Disclosure | null;
  /** today's on-chain total */
  onchain_sol: number | null;
  /**
   * The on-chain total the disclosure is compared with: the first daily snapshot after its as-of day, within 2 days,
   * as pipeline/check-periods.ts matches them (compared_on is that day), else today's total (compared_on null).
   */
  compared_sol: number | null;
  compared_on: string | null;
  coverage: number | null;
  /** coverage in words: see lib/status */
  status: Status;
  /** the disclosed figure is more than 92 days older than our read: shown as a date tag next to the status */
  old: boolean;
  /** set when what is short of the figure today left the addresses after its date: see onchainThen */
  left_since: LeftSince | null;
  staked_share: number | null;
  avg_cost_usd: number | null;
  cost_basis_usd: number | null;
  /** true when the cost basis is computed from purchases, not reported by Coingecko */
  cost_basis_estimated: boolean;
  value_usd: number | null;
  m_nav: number | null;
  registry_id: string | null;
  coingecko_id: string | null;
};

/** A coin's Coingecko price taken with the mNAV snapshot, the one the transfer pipeline filters by. */
export function coinPrice(coin: string): number | null {
  return read<{ prices: Record<string, { usd: number | null }> }>("coingecko/mnav.json")?.prices[coin]?.usd ?? null;
}

/** The one SOL price every static figure uses: Coingecko, taken with the mNAV snapshot. */
export type SolPrice = { usd: number; day: string; at: string };

export function solPrice(): SolPrice | null {
  const m = read<{ fetched_at: string; prices: Record<string, { usd: number | null }> }>("coingecko/mnav.json");
  const usd = m?.prices.solana?.usd;
  if (m && usd) return { usd, day: m.fetched_at.slice(0, 10), at: m.fetched_at };
  const f = read<{ fetched_at?: string; prices: [string, number][] }>("coingecko/sol-price-daily.json");
  const last = f?.prices.at(-1);
  return last ? { day: last[0], usd: last[1], at: f?.fetched_at ?? last[0] } : null;
}

/** What the ETFs paid for the SOL they hold, from pipeline/derive-underwater.ts. */
export type Underwater = {
  price_through: string;
  etf: {
    all_sol: number;
    dated_sol: number;
    avg_entry: number;
    median_entry: number;
    excluded: { reason: string; sol: number; why: string }[];
    funds: { id: string; ticker: string; held: number; dated: number; avg_entry: number }[];
    lots: { date: string; price: number; sol: number; funds: string[] }[];
  };
  companies: { id: string; name: string; symbol: string; sol: number; avg_cost: number }[];
  combined: { sol: number; avg_entry: number };
};

export const underwater = () => read<Underwater>("derived/underwater.json");

/** Coingecko's mNAV per company, from the same snapshot as solPrice(). */
function snapshotMnav(id: string): number | null {
  const m = read<{ companies: { id: string; m_nav: number | null }[] }>("coingecko/mnav.json");
  return m?.companies.find((c) => c.id === id)?.m_nav ?? null;
}

export function company(id: string): CompanyFile | null {
  return read<CompanyFile>(`coingecko/entities/${id}.json`);
}

export function onchainEntity(id: string): OnchainEntity | null {
  // The file keeps its totals in a nested object; flatten them for the pages.
  const raw = read<Omit<OnchainEntity, keyof OnchainTotals | "stake_account_count"> & { totals: OnchainTotals & { stake_accounts: number } }>(
    `onchain/entities/${id}.json`,
  );
  if (!raw) return null;
  const { totals, ...rest } = raw;
  const { stake_accounts: stake_account_count, ...t } = totals;
  return { ...rest, ...t, stake_account_count };
}

export function registryEntity(id: string): RegistryEntity | null {
  return read<RegistryEntity>(`registry/entities/${id}.json`);
}

const addDays = (day: string, n: number) => new Date(Date.parse(day) + n * 86_400_000).toISOString().slice(0, 10);

/**
 * The first daily on-chain snapshot after an as-of day, within 2 days: the rule of pipeline/check-periods.ts. Only a
 * snapshot taken after the holder's last wallet was attributed counts: an older one read fewer addresses.
 */
export function onchainAfter(registryId: string, asOf: string): { date: string; total_sol: number } | null {
  const day = asOf.slice(0, 10);
  const attributed = (registryEntity(registryId)?.wallets ?? []).reduce((a, w) => (w.added > a ? w.added : a), "").slice(0, 10);
  const points = read<{ points: { date: string; total_sol: number }[] }>(`onchain/history/${registryId}.json`)?.points ?? [];
  return points.find((p) => p.date > day && p.date <= addDays(day, 2) && p.date > attributed) ?? null;
}

/**
 * What a fund's addresses held the day after `asOf`, worked back from the chain: today's total with every later move into
 * or out of them undone (a creation reaches the chain a day or so after the books). Staking rewards earned since stay in
 * it. For the funds whose whole history pipeline/fetch-arrivals.ts reads.
 */
function onchainThen(registryId: string, asOf: string, today: number): { on: string; total_sol: number; net: number } | null {
  const flows = read<{ funds: Record<string, { flows: [number, number, string][] }> }>("onchain/arrivals.json")?.funds[registryId]?.flows;
  if (!flows || !asOf) return null;
  const on = addDays(asOf.slice(0, 10), 1);
  const from = Date.parse(addDays(on, 1)) / 1000;
  const net = flows.reduce((a, [t, sol]) => (t >= from ? a + sol : a), 0);
  return { on, total_sol: today - net, net };
}

export function onchainMeta(): { slot: number; fetched_at: string } | null {
  const s = read<OnchainSummary>("onchain/summary.json");
  return s ? { slot: s.slot, fetched_at: s.fetched_at } : null;
}

export function treasuryMeta(): { fetched_at: string } | null {
  const t = read<TreasuryFile>("coingecko/treasury-solana.json");
  return t ? { fetched_at: t.fetched_at } : null;
}

const SOURCE_LABEL: Record<EtfFund["method"], string> = {
  "21shares_api": "Issuer data feed",
  bitwise_page: "Issuer website",
  issuer_page: "Issuer website",
  manual: "Issuer website, recorded by hand",
};

export function rows(): Row[] {
  const price = solPrice()?.usd ?? null;
  const summary = read<OnchainSummary>("onchain/summary.json");
  const onchain = new Map((summary?.entities ?? []).map((e) => [e.entity_id, e]));
  const funds = read<{ funds: EtfFund[] }>("etf/holdings.json")?.funds ?? [];
  const out: Row[] = [];

  const withChain = (base: Omit<Row, "onchain_sol" | "compared_sol" | "compared_on" | "coverage" | "status" | "old" | "left_since" | "staked_share">): Row => {
    const oc = base.registry_id ? onchain.get(base.registry_id) : undefined;
    // a disclosure is compared with the chain on its own date, so a figure nobody updates keeps its coverage
    const after = oc && base.disclosed ? onchainAfter(base.registry_id!, base.disclosed.as_of) : null;
    const compared = after ? after.total_sol : oc ? oc.total_sol : null;
    const coverage = compared !== null && base.disclosed?.sol ? compared / base.disclosed.sol : null; // a disclosed 0 has no ratio
    // a figure older than our snapshots, such as one from a quarterly report: the SOL short of it today may have left since
    const then = oc && base.disclosed?.sol && !after && !atLeast(coverage) ? onchainThen(base.registry_id!, base.disclosed.as_of, oc.total_sol) : null;
    const thenCoverage = then ? then.total_sol / base.disclosed!.sol : null;
    return {
      ...base,
      onchain_sol: oc ? oc.total_sol : null,
      compared_sol: compared,
      compared_on: after?.date ?? null,
      coverage,
      // a figure with no attributed address yet is not checked on-chain; a disclosed 0 is a figure too
      status: !oc && base.disclosed?.sol ? "not_attributed" : base.disclosed?.sol === 0 ? "zero" : statusOf(coverage),
      old: isOld(base.disclosed?.as_of, summary?.fetched_at),
      left_since: then && statusOf(thenCoverage) === "matches" ? { ...then, coverage: thenCoverage! } : null,
      staked_share: oc && oc.total_sol > 0 ? oc.staked_share : null,
    };
  };

  for (const f of funds) {
    const disclosed: Disclosure | null =
      f.sol_held && f.as_of ? { sol: f.sol_held, as_of: f.as_of, source_url: f.page_url, source_label: /sec\.gov/.test(f.page_url) ? "SEC filing, recorded by hand" : SOURCE_LABEL[f.method] } : null;
    out.push(
      withChain({
        id: f.registry_id ?? `etf-${f.ticker.toLowerCase()}`,
        kind: "etf",
        name: f.name,
        ticker: f.ticker,
        issuer: f.issuer,
        country: f.listing,
        disclosed,
        avg_cost_usd: null,
        cost_basis_usd: null,
        cost_basis_estimated: false,
        value_usd: disclosed && price ? disclosed.sol * price : null,
        m_nav: null,
        registry_id: f.registry_id,
        coingecko_id: null,
      }),
    );
  }

  // Registry ETFs whose disclosed holdings are not sourced yet still show their on-chain total.
  const listed = new Set(out.map((r) => r.registry_id));
  for (const e of onchain.values()) {
    if (e.kind !== "etf" || listed.has(e.entity_id)) continue;
    const reg = registryEntity(e.entity_id);
    out.push(
      withChain({
        id: e.entity_id,
        kind: "etf",
        name: reg?.name ?? e.name,
        ticker: e.ticker,
        issuer: null,
        country: null,
        disclosed: null,
        avg_cost_usd: null,
        cost_basis_usd: null,
        cost_basis_estimated: false,
        value_usd: price ? e.total_sol * price : null,
        m_nav: null,
        registry_id: e.entity_id,
        coingecko_id: null,
      }),
    );
  }

  for (const c of read<TreasuryFile>("coingecko/treasury-solana.json")?.companies ?? []) {
    if (!c.entity_id) continue;
    const file = company(c.entity_id);
    const h = file?.profile.holdings?.find((x) => x.coin_id === "solana");
    const lastTx = file?.transactions.at(-1);
    // Coingecko often has no cost basis for a company. Then estimate it from the
    // purchases (each valued as reported, or at that day's SOL price), sales excluded.
    const buys = file?.transactions.filter((t) => t.type === "buy") ?? [];
    const estimable = buys.length > 0 && buys.every((t) => t.value_usd !== null) && !file?.transactions.some((t) => t.type !== "buy");
    const cgCost = h?.total_entry_value_usd || null;
    const cost = cgCost ?? (estimable ? buys.reduce((a, t) => a + (t.value_usd ?? 0), 0) : null);
    const avg = cost && c.total_holdings ? cost / c.total_holdings : null;
    out.push(
      withChain({
        id: c.entity_id,
        kind: "company",
        name: c.name,
        ticker: c.symbol.replace(/\.US$/, ""),
        issuer: null,
        country: c.country,
        disclosed: {
          sol: c.total_holdings,
          as_of: lastTx?.day ?? "",
          source_url: lastTx?.source_url ?? "",
          source_label: "Company filing, via Coingecko",
        },
        avg_cost_usd: avg,
        cost_basis_usd: cost,
        cost_basis_estimated: cost !== null && cgCost === null,
        value_usd: price ? c.total_holdings * price : null,
        m_nav: snapshotMnav(c.entity_id),
        registry_id: registryEntity(c.entity_id) ? c.entity_id : null,
        coingecko_id: c.entity_id,
      }),
    );
  }
  return out;
}

export function row(id: string): Row | null {
  return rows().find((r) => r.id === id) ?? null;
}

// ---------- insights ----------

type ValidatorFile = {
  fetched_at: string;
  network_active_stake_sol: number;
  validators: Record<string, { name: string | null; website: string | null; identity?: string; country?: string | null; commission: number; activated_stake_sol: number; delinquent: boolean }>;
};

export function validators(): ValidatorFile | null {
  return read<ValidatorFile>("onchain/validators.json");
}

export type ValidatorInsight = {
  vote: string;
  name: string | null;
  /** onchain: self-published validator info; label: data/registry/validator-labels.json, with its source */
  name_source: "onchain" | "label" | null;
  label_source: string | null;
  website: string | null;
  logo: string | null;
  commission: number | null;
  validator_stake_sol: number | null;
  tracked_sol: number;
  /** share of the validator's whole stake that comes from tracked entities */
  tracked_share: number | null;
  entities: { id: string; name: string; sol: number; logo: string | null }[];
};

export type CustodyInsight = {
  id: string;
  name: string;
  ticker: string | null;
  logo: string | null;
  onchain_sol: number;
  staked_share: number;
  controlling_keys: number;
  largest_key_share: number;
  validator_count: number;
  top_validator_share: number;
};

export function insights(): { validators: ValidatorInsight[]; custody: CustodyInsight[]; fetched_at: string | null } {
  const vf = validators();
  const labels = read<{ labels: Record<string, { name: string; source: string }> }>("registry/validator-labels.json")?.labels ?? {};
  const byVote = new Map<string, ValidatorInsight>();
  const custody: CustodyInsight[] = [];

  for (const r of rows()) {
    if (!r.registry_id) continue;
    const oc = onchainEntity(r.registry_id);
    if (!oc || oc.total_sol <= 0) continue;

    for (const v of oc.validators) {
      const meta = vf?.validators[v.voter];
      const cur =
        byVote.get(v.voter) ??
        ({
          vote: v.voter,
          name: meta?.name ?? labels[v.voter]?.name ?? null,
          name_source: meta?.name ? "onchain" : labels[v.voter] ? "label" : null,
          label_source: meta?.name ? null : (labels[v.voter]?.source ?? null),
          website: meta?.website ?? null,
          logo: validatorLogo(v.voter),
          commission: meta?.commission ?? null,
          validator_stake_sol: meta?.activated_stake_sol ?? null,
          tracked_sol: 0,
          tracked_share: null,
          entities: [],
        } satisfies ValidatorInsight);
      cur.tracked_sol += v.delegated_sol;
      cur.entities.push({ id: r.id, name: r.ticker ?? r.name, sol: v.delegated_sol, logo: rowLogo(r) });
      byVote.set(v.voter, cur);
    }

    // Who can move the SOL: a stake account is controlled by its withdraw authority, a wallet by itself.
    const byKey = new Map<string, number>();
    for (const s of oc.stake_accounts) byKey.set(s.withdrawer, (byKey.get(s.withdrawer) ?? 0) + s.sol);
    for (const w of oc.wallets) if (w.kind === "wallet" && w.sol > 0) byKey.set(w.address, (byKey.get(w.address) ?? 0) + w.sol);
    const largest = Math.max(0, ...byKey.values());
    const topValidator = oc.validators[0]?.delegated_sol ?? 0;
    if (oc.total_sol < 1) continue; // dust (SkyAI holds 0.45 SOL): no custody to describe
    custody.push({
      id: r.id,
      name: r.name,
      ticker: r.ticker,
      logo: rowLogo(r),
      onchain_sol: oc.total_sol,
      staked_share: oc.staked_share,
      controlling_keys: [...byKey.values()].filter((x) => x >= 1).length,
      // of the SOL a key controls directly: liquid staking tokens sit in a pool, not under the holder's keys
      largest_key_share: largest / Math.max(1e-9, [...byKey.values()].reduce((a, b) => a + b, 0)),
      validator_count: oc.validators.length,
      top_validator_share: oc.active_stake_sol > 0 ? topValidator / oc.active_stake_sol : 0,
    });
  }

  const vals = [...byVote.values()]
    .map((v) => ({ ...v, tracked_share: v.validator_stake_sol ? Math.min(v.tracked_sol / v.validator_stake_sol, 1) : null }))
    .sort((a, b) => b.tracked_sol - a.tracked_sol);
  return { validators: vals, custody: custody.sort((a, b) => b.onchain_sol - a.onchain_sol), fetched_at: vf?.fetched_at ?? null };
}

// ---------- daily flows ----------

export type FlowRow = {
  day: string;
  disclosed_sol: number | null;
  disclosed_change: number | null;
  onchain_sol: number | null;
  onchain_change: number | null;
  /** addresses that entered the registry that day: part of the change is SOL we started reading, not SOL that moved */
  added_addresses: number;
};

/** One row per day with the issuer's figure and the on-chain total, newest first. */
export function flows(r: Row): FlowRow[] {
  const etf = r.kind === "etf" && r.ticker && r.disclosed ? read<{ points: { as_of: string; sol_held: number }[] }>(`etf/history/${r.ticker}.json`) : null;
  const chain = r.registry_id ? read<{ points: { date: string; total_sol: number }[] }>(`onchain/history/${r.registry_id}.json`) : null;
  const days = new Map<string, { d: number | null; o: number | null }>();
  for (const p of etf?.points ?? []) days.set(p.as_of, { d: p.sol_held, o: days.get(p.as_of)?.o ?? null });
  for (const p of chain?.points ?? []) days.set(p.date, { d: days.get(p.date)?.d ?? null, o: p.total_sol });

  const added = new Map<string, number>();
  for (const w of r.registry_id ? (registryEntity(r.registry_id)?.wallets ?? []) : []) if (w.added) added.set(w.added.slice(0, 10), (added.get(w.added.slice(0, 10)) ?? 0) + 1);

  const out: FlowRow[] = [];
  let lastD: number | null = null;
  let lastO: number | null = null;
  for (const day of [...days.keys()].sort()) {
    const { d, o } = days.get(day)!;
    out.push({
      day,
      disclosed_sol: d,
      disclosed_change: d !== null && lastD !== null ? d - lastD : null,
      onchain_sol: o,
      onchain_change: o !== null && lastO !== null ? o - lastO : null,
      // the first snapshot holds every address, so only a later one can have grown by new ones
      added_addresses: lastO !== null ? (added.get(day) ?? 0) : 0,
    });
    if (d !== null) lastD = d;
    if (o !== null) lastO = o;
  }
  return out.reverse();
}

// ---------- weekly report ----------

const DAY_MS = 24 * 60 * 60 * 1000;
const shiftDay = (d: string, days: number) => new Date(Date.parse(`${d}T00:00:00Z`) + days * DAY_MS).toISOString().slice(0, 10);

export type SeriesChange = { id: string; name: string; start: number | null; end: number; change: number | null };

export type WeeklyReport = {
  /** Baseline day for week-on-week changes; the period covers the seven days after it. */
  start: string;
  period_start: string;
  end: string;
  price_start: number | null;
  price_end: number | null;
  disclosed_total: number;
  onchain_total: number;
  verified: { id: string; name: string; coverage: number }[];
  partial: { id: string; name: string; coverage: number; missing_sol: number }[];
  no_wallets: { id: string; name: string; disclosed_sol: number }[];
  /** First day any daily series was recorded; weekly changes need a point on or before `start`. */
  history_since: string | null;
  /** First day on which a week-on-week change can be computed. */
  weekly_from: string | null;
  disclosed_changes: SeriesChange[];
  onchain_changes: SeriesChange[];
  purchases: { id: string; name: string; day: string; sol: number; usd: number | null; source_url: string }[];
  top_validators: { name: string; share: number }[];
  tracked_stake_sol: number;
};

/** Value of a newest-first series on or before `day`, or null when the series starts later. */
function valueAt(points: { day: string; v: number | null }[], day: string): number | null {
  return points.find((p) => p.day <= day && p.v !== null)?.v ?? null;
}

/** The last seven days, every figure computed from the committed data. */
export function weeklyReport(): WeeklyReport {
  const prices = read<{ prices: [string, number][] }>("coingecko/sol-price-daily.json")?.prices ?? [];
  const end = prices.at(-1)?.[0] ?? new Date().toISOString().slice(0, 10);
  const start = shiftDay(end, -7);
  const priceOn = (d: string) => [...prices].reverse().find((p) => p[0] <= d)?.[1] ?? null;

  const all = rows();
  const both = all.filter((r) => r.disclosed && r.onchain_sol !== null && r.coverage !== null);
  const disclosedChanges: SeriesChange[] = [];
  const onchainChanges: SeriesChange[] = [];
  let historySince: string | null = null;
  const purchases: WeeklyReport["purchases"] = [];

  for (const r of all) {
    const fl = flows(r);
    const first = fl.at(-1)?.day;
    if (first && (!historySince || first < historySince)) historySince = first;
    const label = r.ticker && all.filter((x) => x.ticker === r.ticker).length === 1 ? r.ticker : r.name;
    const d = fl.map((x) => ({ day: x.day, v: x.disclosed_sol }));
    const o = fl.map((x) => ({ day: x.day, v: x.onchain_sol }));
    const dEnd = valueAt(d, end);
    const oEnd = valueAt(o, end);
    if (r.kind === "etf" && dEnd !== null) {
      const s = valueAt(d, start);
      disclosedChanges.push({ id: r.id, name: label, start: s, end: dEnd, change: s === null ? null : dEnd - s });
    }
    if (oEnd !== null) {
      const s = valueAt(o, start);
      onchainChanges.push({ id: r.id, name: label, start: s, end: oEnd, change: s === null ? null : oEnd - s });
    }
    if (r.kind === "company" && r.coingecko_id) {
      for (const t of company(r.coingecko_id)?.transactions ?? []) {
        if (t.day > start && t.day <= end && t.holding_net_change !== 0) {
          purchases.push({ id: r.id, name: r.name, day: t.day, sol: t.holding_net_change, usd: t.value_usd, source_url: t.source_url });
        }
      }
    }
  }

  const ins = insights();
  const tracked = ins.validators.reduce((a, v) => a + v.tracked_sol, 0);
  const byChange = (a: SeriesChange, b: SeriesChange) => Math.abs(b.change ?? 0) - Math.abs(a.change ?? 0) || b.end - a.end;

  return {
    start,
    period_start: shiftDay(start, 1),
    end,
    price_start: priceOn(start),
    price_end: priceOn(end),
    disclosed_total: all.reduce((a, r) => a + (r.disclosed?.sol ?? 0), 0),
    onchain_total: all.reduce((a, r) => a + (r.onchain_sol ?? 0), 0),
    verified: both.filter((r) => atLeast(r.coverage)).map((r) => ({ id: r.id, name: r.ticker ?? r.name, coverage: r.coverage! })),
    partial: both
      .filter((r) => !atLeast(r.coverage))
      .map((r) => ({ id: r.id, name: r.ticker ?? r.name, coverage: r.coverage!, missing_sol: r.disclosed!.sol - r.compared_sol! })),
    no_wallets: all
      .filter((r) => r.disclosed && r.onchain_sol === null)
      .sort((a, b) => b.disclosed!.sol - a.disclosed!.sol)
      .map((r) => ({ id: r.id, name: r.ticker ?? r.name, disclosed_sol: r.disclosed!.sol })),
    history_since: historySince,
    weekly_from: historySince ? shiftDay(historySince, 7) : null,
    disclosed_changes: disclosedChanges.sort(byChange),
    onchain_changes: onchainChanges.sort(byChange),
    purchases: purchases.sort((a, b) => b.day.localeCompare(a.day)),
    top_validators: ins.validators.slice(0, 3).map((v) => ({ name: v.name ?? shortAddress(v.vote), share: tracked ? v.tracked_sol / tracked : 0 })),
    tracked_stake_sol: tracked,
  };
}


// ---------- terminal ----------

export type Purchase = CompanyTx & { id: string; name: string; ticker: string | null };

/** Most recent treasury transactions across all companies, newest first. */
export function latestPurchases(n: number): Purchase[] {
  const out: Purchase[] = [];
  for (const r of rows()) {
    if (r.kind !== "company") continue;
    for (const t of company(r.id)?.transactions ?? []) out.push({ ...t, id: r.id, name: r.name, ticker: r.ticker });
  }
  return out.sort((a, b) => b.day.localeCompare(a.day)).slice(0, n);
}

export type TerminalStats = {
  slot: number | null;
  onchain_at: string | null;
  treasury_at: string | null;
  companies: number;
  funds: number;
  funds_with_wallets: number;
  wallets: number;
  stake_accounts: number;
};

export function terminalStats(): TerminalStats {
  const all = rows();
  let wallets = 0;
  let stake = 0;
  for (const r of all) {
    if (!r.registry_id) continue;
    wallets += registryEntity(r.registry_id)?.wallets.length ?? 0;
    stake += onchainEntity(r.registry_id)?.stake_account_count ?? 0;
  }
  const m = onchainMeta();
  return {
    slot: m?.slot ?? null,
    onchain_at: m?.fetched_at ?? null,
    treasury_at: treasuryMeta()?.fetched_at ?? null,
    companies: all.filter((r) => r.kind === "company").length,
    funds: all.filter((r) => r.kind === "etf").length,
    funds_with_wallets: all.filter((r) => r.kind === "etf" && r.onchain_sol !== null).length,
    wallets,
    stake_accounts: stake,
  };
}

export type Source = { key: string; label: string; at: string | null };

/** When each source last had a good run: a refresh step that fails keeps its last good file, with that run's time. */
export function sources(): Source[] {
  const at = (rel: string, field = "fetched_at") => {
    const v = read<Record<string, unknown>>(rel)?.[field];
    return typeof v === "string" ? v : null;
  };
  return [
    { key: "onchain", label: "Solana holdings", at: at("onchain/summary.json") },
    { key: "etf", label: "Issuer holdings", at: at("etf/holdings.json", "updated_at") },
    { key: "etp", label: "ETP issuer pages", at: at("etf/crosschain-issuer.json") },
    { key: "treasury", label: "Coingecko treasuries", at: at("coingecko/treasury-solana.json") },
    { key: "mnav", label: "Coingecko mNAV", at: at("coingecko/mnav.json") },
    { key: "supply", label: "Coingecko supply", at: at("coingecko/supply.json") },
    { key: "rwa", label: "Coingecko tokenized shares", at: at("coingecko/rwa.json") },
    { key: "purchases", label: "Coingecko filings", at: at("coingecko/purchases.json") },
    { key: "btc", label: "Bitcoin holdings", at: at("onchain/btc.json") },
    { key: "evm", label: "EVM and Hyperliquid holdings", at: at("onchain/evm.json") },
    { key: "rewards", label: "Staking income", at: at("onchain/rewards.json") },
    { key: "second", label: "Coingecko wallet balances", at: at("coingecko/solana-wallets.json") },
    { key: "flows", label: "Solana flows", at: at("onchain/flows.json") },
    { key: "transfers", label: "Transfers", at: at("onchain/transfers.json") },
    { key: "validators", label: "Validators", at: at("onchain/validators.json") },
    { key: "market", label: "ETF prices and flows", at: at("market/etf-market.json") },
  ];
}

// ---------- mNAV lab ----------

export type MnavHolding = { coin: string; amount: number; avg_cost_usd: number | null; cost_usd: number | null; value_usd: number | null };
export type MnavCompany = {
  logo: string | null;
  id: string;
  name: string;
  symbol: string;
  country: string;
  m_nav: number | null;
  treasury_value_usd: number | null;
  holdings: MnavHolding[];
  /** this company has its own page here (SOL treasuries) */
  page: boolean;
};
export type MnavData = { fetched_at: string; prices: Record<string, { usd: number | null; change_24h: number | null }>; companies: MnavCompany[] };

/** Seven significant digits: the lab shows rounded figures, and the long floats only make the page heavier. */
const sig = <T extends number | null>(n: T): T => (n === null ? n : (Number(n.toPrecision(7)) as T));

/** Each lab coin's price, 24h and 7d change and 7-day sparkline, from the /coins/markets call of fetch-supply. */
export type CoinHead = { symbol: string; logo: string | null; price: number | null; change_24h: number | null; change_7d: number | null; spark: number[]; at: string };
export function coinHeads(): Record<string, CoinHead> {
  const s = read<{ fetched_at: string; coins: Record<string, { symbol?: string; price?: number | null; change_24h?: number | null; change_7d?: number | null; sparkline_7d?: number[] }> }>("coingecko/supply.json");
  if (!s) return {};
  return Object.fromEntries(
    Object.entries(s.coins)
      .filter(([, c]) => c.symbol && c.sparkline_7d?.length)
      .map(([id, c]) => [id, { symbol: c.symbol!, logo: coinLogo(id), price: c.price ?? null, change_24h: c.change_24h ?? null, change_7d: c.change_7d ?? null, spark: c.sparkline_7d!, at: s.fetched_at }]),
  );
}

export function mnavData(): MnavData | null {
  const d = read<Omit<MnavData, "companies"> & { companies: Omit<MnavCompany, "page" | "logo">[] }>("coingecko/mnav.json");
  if (!d) return null;
  const byId = new Map(rows().map((r) => [r.id, r]));
  const bought = read<PurchasesFile>("coingecko/purchases.json")?.companies ?? {};
  return {
    fetched_at: d.fetched_at,
    prices: d.prices,
    companies: d.companies.map(({ id, name, symbol, country, m_nav, treasury_value_usd, holdings }) => ({
      id,
      name,
      symbol,
      country,
      m_nav,
      treasury_value_usd: sig(treasury_value_usd),
      // where the Coingecko profile has no SOL cost, use the average cost from the company's own purchase history
      holdings: holdings.map(({ coin, amount, avg_cost_usd, cost_usd, value_usd }) => {
        // otherwise the average price of the reported purchases (Coingecko transaction history)
        const avg = cost_usd !== null ? null : coin === "solana" && byId.get(id)?.avg_cost_usd ? byId.get(id)!.avg_cost_usd : averageBuy(bought[id], coin);
        return { coin, amount, avg_cost_usd: sig(avg_cost_usd ?? avg), cost_usd: sig(cost_usd ?? (avg !== null ? avg * amount : null)), value_usd: sig(value_usd) };
      }),
      page: byId.has(id),
      logo: logoOf({ id, name, kind: "treasury_company" }),
    })),
  };
}

// ---------- flows ----------

type FlowFileEvent = { sig: string; time: number; fund: string; type: "IN" | "OUT" | "STAKE" | "UNSTAKE"; sol: number; counterparty?: string; counterparty_label?: string; counterparty_fund?: string; validator?: string };
export type FlowKind = FlowFileEvent["type"];
/** compact event for the browser: time (ms), fund index, kind, SOL, counterparty label */
export type FlowEv = { t: number; f: number; k: FlowKind; s: number; c: string | null; sig: string };
export type FlowFund = { id: string; page: string | null; ticker: string; name: string; short: string; logo: string | null };
export type FlowTotals = { in: number; out: number; staked: number; unstaked: number; count: number; last: number | null };
export type FlowsData = { fetched_at: string; window_days: number; funds: FlowFund[]; events: FlowEv[]; totals: Record<"1" | "7" | "30", FlowTotals[]> };

/** Real fund flows from data/onchain/flows.json, trimmed for the browser. */
export function flowsData(maxEvents = 1500): FlowsData | null {
  const file = read<{ fetched_at: string; window_days: number; events: FlowFileEvent[] }>("onchain/flows.json");
  if (!file) return null;
  const byRegistry = new Map(rows().filter((r) => r.registry_id).map((r) => [r.registry_id!, r]));
  const vnames = new Map(insights().validators.map((v) => [v.vote, v.name]));
  const ids = [...new Set(file.events.map((e) => e.fund))];
  const funds: FlowFund[] = ids.map((id) => {
    const r = byRegistry.get(id);
    const reg = registryEntity(id);
    const name = r?.name ?? reg?.name ?? id;
    const etf = (r?.kind ?? reg?.kind) === "etf";
    // the issuer for a fund (Bitwise), the short name for a company, and its logo, for the per-fund tables
    return { id, page: r?.id ?? null, ticker: r?.ticker ?? reg?.ticker ?? id.slice(0, 5).toUpperCase(), name, short: shortName(name, etf ? "etf" : undefined), logo: r ? rowLogo(r) : logoOf({ id, name, kind: etf ? "etf" : "treasury_company" }) };
  });
  const idx = new Map(ids.map((id, i) => [id, i]));
  const label = (e: FlowFileEvent): string | null => {
    if (e.validator) return vnames.get(e.validator) ?? shortAddress(e.validator);
    if (e.counterparty_fund) return byRegistry.get(e.counterparty_fund)?.ticker ?? e.counterparty_fund;
    if (e.counterparty_label) return e.counterparty_label;
    return e.counterparty ? shortAddress(e.counterparty) : null;
  };
  const events = file.events.slice(0, maxEvents).map((e) => ({ t: e.time, f: idx.get(e.fund)!, k: e.type, s: Math.round(e.sol * 10) / 10, c: label(e), sig: e.sig }));
  const now = Date.parse(file.fetched_at);
  const totals = Object.fromEntries(
    (["1", "7", "30"] as const).map((d) => {
      const t: FlowTotals[] = funds.map(() => ({ in: 0, out: 0, staked: 0, unstaked: 0, count: 0, last: null }));
      for (const e of file.events) {
        const x = t[idx.get(e.fund)!];
        x.last = Math.max(x.last ?? 0, e.time);
        if (e.time < now - Number(d) * 86_400_000) continue;
        x.count++;
        if (e.type === "IN") x.in += e.sol;
        else if (e.type === "OUT") x.out += e.sol;
        else if (e.type === "STAKE") x.staked += e.sol;
        else x.unstaked += e.sol;
      }
      return [d, t];
    }),
  ) as FlowsData["totals"];
  return { fetched_at: file.fetched_at, window_days: file.window_days, funds, events, totals };
}

// ---------- purchase history (all coins) ----------

/** [day, coin, type, amount (+ buy, - sell), balance after, value USD, price USD, value source, source URL] */
export type PurchaseRow = [string, string, string, number, number, number | null, number | null, "cg" | "price" | "fixed" | null, string, number?];
type PurchasesFile = { fetched_at: string; companies: Record<string, PurchaseRow[]>; weekly_prices: Record<string, [string, number][]> };

/** Average price paid for a coin over all reported purchases, if every purchase has a USD value. */
function averageBuy(list: PurchaseRow[] | undefined, coin: string): number | null {
  const buys = (list ?? []).filter((r) => r[1] === coin && r[3] > 0);
  if (!buys.length || buys.some((r) => r[5] === null)) return null;
  const amount = buys.reduce((a, r) => a + r[3], 0);
  return amount > 0 ? buys.reduce((a, r) => a + r[5]!, 0) / amount : null;
}

/** One company's purchases and sales, with weekly prices of its coins from its first transaction. */
export function purchases(id: string): { fetched_at: string; rows: PurchaseRow[]; prices: Record<string, [string, number][]> } | null {
  const f = read<PurchasesFile>("coingecko/purchases.json");
  const list = f?.companies[id];
  if (!f || !list?.length) return null;
  const from = list[0][0];
  const coins = [...new Set(list.map((r) => r[1]))];
  return { fetched_at: f.fetched_at, rows: list, prices: Object.fromEntries(coins.map((c) => [c, (f.weekly_prices[c] ?? []).filter(([d]) => d >= from)])) };
}

// ---------- Bitcoin ----------

export type BtcEntity = {
  id: string;
  name: string;
  kind: "etf" | "treasury_company";
  ticker: string | null;
  coingecko_entity_id: string | null;
  disclosed: { btc: number; as_of: string | null; source: "coingecko" | "issuer"; source_url: string | null; via?: string } | null;
  onchain_btc: number;
  coverage: number | null;
  /** followed_from: found by following a registry address's change chain to where its coins sit now */
  addresses: { address: string; btc: number; tx_count: number; followed_from?: string }[];
};
export type BtcData = { fetched_at: string; block_height: number; entities: BtcEntity[] };

/** Bitcoin held by attributed addresses, from data/onchain/btc.json. */
export function btcData(): BtcData | null {
  return read<BtcData>("onchain/btc.json");
}

// ---------- Other chains (Bitcoin and EVM) ----------

export type ChainRow = {
  key: string;
  id: string;
  name: string;
  kind: "etf" | "treasury_company" | "government";
  ticker: string | null;
  coin: string;
  onchain: number;
  /** EVM only: the same addresses summed from Coingecko's on-chain wallet balances API, where it read them. */
  coingecko_wallets?: number | null;
  /** EVM only: how many addresses count the Coingecko reading and how many the RPC one. */
  reading?: { coingecko: number; rpc: number };
  /** via: who published the issuer's figure when it is not the issuer's own page, such as a holdings tracker */
  disclosed: { amount: number; as_of: string | null; source: "coingecko" | "issuer"; source_url: string | null; via?: string } | null;
  coverage: number | null;
  status: Status;
  /** the disclosed figure is more than 92 days older than our read */
  old: boolean;
  /** a coin after the holder's first one: its addresses are only those that hold it */
  second: boolean;
  /** source: the reading that counts for an EVM address (Coingecko, checked by RPC); absent for Bitcoin and older snapshots */
  addresses: { address: string; amount: number; from?: string; source?: "coingecko" | "rpc" | "p-chain"; reason?: string | null; rpc?: number; coingecko?: number | null; note?: string }[];
};
type EvmFile = { fetched_at: string; entities: Omit<ChainRow, "key" | "status" | "old" | "second">[] };

/** Every entity and coin checked on Bitcoin or an EVM chain, in one shape. */
/**
 * Governments Coingecko lists (data/coingecko/mnav.json) that none of our Bitcoin or EVM entries carries: their
 * Coingecko figure per coin, not yet checked on-chain because their addresses are not attributed.
 */
export function untrackedGovernments(): { id: string; name: string; coin: string; amount: number }[] {
  const ours = new Set<string>();
  for (const file of ["onchain/btc.json", "onchain/evm.json"])
    for (const e of read<{ entities?: { coingecko_entity_id?: string | null }[] }>(file)?.entities ?? []) if (e.coingecko_entity_id) ours.add(e.coingecko_entity_id);
  const govs = read<{ governments?: { id: string; name: string; holdings: { coin: string; amount: number }[] }[] }>("coingecko/mnav.json")?.governments ?? [];
  return govs
    .filter((g) => !ours.has(g.id))
    .flatMap((g) => g.holdings.filter((h) => h.amount > 0).map((h) => ({ id: g.id, name: g.name, coin: h.coin, amount: h.amount })));
}

export function chainRows(): { rows: ChainRow[]; btc_block: number | null; fetched_at: string | null } {
  const btc = btcData();
  const evm = read<EvmFile>("onchain/evm.json");
  const seen = new Set<string>();
  // a holder's first coin keeps every attributed address; on a second coin only those that hold it count,
  // so wallets attributed for one coin do not read as checked for another
  const own = (r: Omit<ChainRow, "second" | "status">): ChainRow => {
    const second = seen.has(r.id);
    seen.add(r.id);
    const addresses = second ? r.addresses.filter((a) => a.amount > 0) : r.addresses;
    const status = second && !addresses.length && r.disclosed?.amount ? "not_attributed" : r.disclosed?.amount === 0 ? "zero" : statusOf(r.coverage);
    return { ...r, addresses, second, status };
  };
  const rows: ChainRow[] = [
    ...(btc?.entities ?? []).map((e) => own({
      key: `${e.id}:bitcoin`,
      id: e.id,
      name: e.name,
      kind: e.kind,
      ticker: e.ticker,
      coin: "bitcoin",
      onchain: e.onchain_btc,
      disclosed: e.disclosed ? { ...e.disclosed, amount: e.disclosed.btc } : null,
      coverage: e.coverage,
      old: isOld(e.disclosed?.as_of, btc?.fetched_at),
      addresses: e.addresses.map((a) => ({ address: a.address, amount: a.btc, ...(a.followed_from ? { from: a.followed_from } : {}) })),
    })),
    ...(evm?.entities ?? []).map((e) => own({ ...e, key: `${e.id}:${e.coin}`, old: isOld(e.disclosed?.as_of, evm?.fetched_at) })),
  ];
  return { rows, btc_block: btc?.block_height ?? null, fetched_at: evm?.fetched_at ?? btc?.fetched_at ?? null };
}

// ---------- Live feed: latest transfers across chains ----------

export type LiveEntity = TransferEntity & { href: string; logo: string | null };
export type LiveFeed = {
  fetched_at: string;
  events: Transfer[];
  entities: Record<string, LiveEntity>;
  prices: Record<string, number | null>;
  addresses: number;
  hot: number;
};

/** The daily transfers file, with a page link per entity, for the live feed's first render. */
export function liveFeed(max = 120): LiveFeed | null {
  const file = read<{ fetched_at: string; entities: Record<string, TransferEntity>; hot: Record<string, unknown[]>; keys: Record<string, Record<string, string[]>>; events: Transfer[] }>("onchain/transfers.json");
  if (!file) return null;
  const pages = new Map(rows().filter((r) => r.registry_id).map((r) => [r.registry_id!, `/entity/${r.id}`]));
  const panel = { etf: "/etfs#chains", treasury_company: "/treasuries#chains-companies", government: "/treasuries#chains-governments" } as const;
  const chainIds = new Set(chainRows().rows.map((r) => r.id));
  const events = file.events.slice(0, max);
  const entities: Record<string, LiveEntity> = {};
  for (const [key, e] of Object.entries(file.entities)) {
    const [family, id] = key.split(":");
    const page = family === "solana" ? pages.get(id) : chainIds.has(id) ? `/entity/${id}` : undefined;
    entities[key] = { ...e, href: page ?? panel[e.kind], logo: logoOf({ id, name: e.name, kind: e.kind }) };
  }
  const prices = read<{ prices: Record<string, { usd: number | null }> }>("coingecko/mnav.json")?.prices ?? {};
  return {
    fetched_at: file.fetched_at,
    events,
    entities,
    prices: Object.fromEntries(Object.entries(prices).map(([c, p]) => [c, p.usd])),
    addresses: Object.values(file.keys).reduce((a, g) => a + Object.values(g).reduce((b, l) => b + l.length, 0), 0),
    hot: Object.values(file.hot).reduce((a, l) => a + l.length, 0),
  };
}

/** Every attributed Solana wallet as Coingecko's on-chain wallet balances API read it, next to the Solana RPC check. */
export type SecondReading = {
  fetched_at: string;
  attribution: string;
  agree_within_sol: number;
  /** the wallets, and the stake accounts whose SOL is read the same way */
  summary: { wallets: number; read: number; agree: number; differ: number; stake_accounts?: number; stake_read?: number; stake_agree?: number; skipped?: string };
  wallets: Record<string, { id: string; rpc: number; cg: number | null; rpc_at: string; cg_at: string | null; used?: "coingecko" | "rpc"; agrees?: boolean }>;
};
export const secondReading = () => read<SecondReading>("coingecko/solana-wallets.json");

/** True when the Solana wallet balances on the site come from Coingecko's on-chain API, so on-chain panels credit GeckoTerminal too. */
export const solanaWalletsFromCoingecko = () => (secondReading()?.summary.read ?? 0) > 0;

/** Credits for a panel built on attributed wallets: Coingecko API for prices and filings (cg), GeckoTerminal when its on-chain API read the wallets (Solana, and EVM with evm). */
export function walletCredit({ cg = true, evm = false }: { cg?: boolean; evm?: boolean } = {}): CreditKind[] | undefined {
  const gt = solanaWalletsFromCoingecko() || (evm && (read<EvmFile>("onchain/evm.json")?.entities ?? []).some((e) => (e.reading?.coingecko ?? 0) > 0));
  const k: CreditKind[] = [...(cg ? (["cg"] as const) : []), ...(gt ? (["gt"] as const) : [])];
  return k.length ? k : undefined;
}

/** The share of all circulating SOL (Coingecko /coins/markets) that companies report, that companies and ETFs report, and that is visible on-chain. */
export function solShare(onchainSol: number): { companies: number; withEtfs: number; onchain: number; circulating: number; at: string } | null {
  const s = read<{ fetched_at: string; coins: { solana?: { circulating_supply: number | null } } }>("coingecko/supply.json");
  const circ = s?.coins.solana?.circulating_supply;
  const companies = read<{ total_holdings: number }>("coingecko/treasury-solana.json")?.total_holdings;
  if (!s || !circ || !companies) return null;
  const etfs = rows()
    .filter((r) => r.kind === "etf")
    .reduce((a, r) => a + (r.disclosed?.sol ?? 0), 0);
  return { companies: companies / circ, withEtfs: (companies + etfs) / circ, onchain: onchainSol / circ, circulating: circ, at: s.fetched_at };
}

/// ---------- tokenized shares: Coingecko real-world assets ----------

type RwaFileEntry = {
  rwa: string;
  name: string;
  symbol: string;
  price: number | null;
  volume_24h: number | null;
  change_24h: number | null;
  price_updated: string | null;
  solana: { name: string; symbol: string; address: string; issuer: string | null }[];
};
/** Below this 24h volume, or older than a day, the on-chain price is not shown. */
const RWA_MIN_VOLUME = 10_000;
const RWA_MAX_AGE_MS = 24 * 3_600_000;

export type Tokenized = RwaFileEntry & {
  /** The price passes the volume and age rules. */
  live: boolean;
  /** Coingecko's mNAV at the exchange price, and the mNAV at the on-chain price (same NAV per share). */
  m_nav: number | null;
  m_nav_onchain: number | null;
  at: string;
};

/** A holder's tokenized shares from Coingecko's real-world asset data (pipeline/fetch-rwa.ts), or null when it has none. */
export function tokenized(...ids: (string | null | undefined)[]): Tokenized | null {
  const file = read<{ fetched_at: string; holders: Record<string, RwaFileEntry> }>("coingecko/rwa.json");
  const id = ids.find((i) => i && file?.holders[i]);
  if (!file || !id) return null;
  const h = file.holders[id];
  const age = h.price_updated ? Date.parse(file.fetched_at) - Date.parse(h.price_updated) : Infinity;
  const live = h.price !== null && (h.volume_24h ?? 0) >= RWA_MIN_VOLUME && age < RWA_MAX_AGE_MS;
  const c = read<{ companies: { id: string; m_nav: number | null; nav_per_share_usd?: number | null }[] }>("coingecko/mnav.json")?.companies.find((x) => ids.includes(x.id));
  const nav = c?.nav_per_share_usd;
  return { ...h, live, m_nav: c?.m_nav ?? null, m_nav_onchain: live && nav ? h.price! / nav : null, at: file.fetched_at };
}

/// ---------- headlines: Coingecko news matched by data/registry/news-aliases.json ----------

export type News = { items: NewsItem[]; at: string };
const newsFile = () => read<{ fetched_at: string; items: NewsItem[] }>("coingecko/news.json");
const newsAliases = () => read<Aliases>("registry/news-aliases.json");

/** Up to five headlines that name a holder, newest first; null when none does. */
export function newsFor(...ids: (string | null | undefined)[]): News | null {
  const file = newsFile();
  const al = newsAliases();
  const alias = ids.map((i) => (i ? al?.holders[i] : undefined)).find(Boolean);
  if (!file || !alias) return null;
  const items = pick(file.items, (t) => namesHolder(t, alias), al?.skip);
  return items.length ? { items, at: file.fetched_at } : null;
}

/** Up to five headlines about the SOL funds, for the ETF page. */
export function etfNews(): News | null {
  const file = newsFile();
  const al = newsAliases();
  if (!file || !al) return null;
  const items = pick(file.items, (t) => aboutSolanaFunds(t, al), al.skip);
  return items.length ? { items, at: file.fetched_at } : null;
}

// ---------- top holders of a company's own liquid staking token ----------

type LstTopFile = {
  fetched_at: string;
  tokens: Record<string, { symbol: string; company: string; last_updated_at: string | null; holders: { rank: number; address: string; amount: number; percentage: number; attributed: boolean }[] }>;
};
export type LstTop = {
  mint: string;
  symbol: string;
  as_of: string;
  /** the company's best-ranked wallet among the top 20, and every rank it holds */
  best: { rank: number; address: string; share: number } | null;
  ranks: number[];
  /** share of supply in the company's wallets, and of what the top 20 hold together */
  own_share: number;
  own_of_top: number;
  holders: number;
};

/** Coingecko's top 20 holders of each liquid staking token a company runs (pipeline/fetch-lst-holders.ts), joined with its wallets. */
export function lstTopHolders(registryId: string): LstTop[] {
  const file = read<LstTopFile>("coingecko/lst-holders.json");
  if (!file) return [];
  return Object.entries(file.tokens)
    .filter(([, t]) => t.company === registryId)
    .map(([mint, t]) => {
      const mine = t.holders.filter((h) => h.attributed);
      const top = t.holders.reduce((a, h) => a + h.percentage, 0);
      const own = mine.reduce((a, h) => a + h.percentage, 0);
      return {
        mint,
        symbol: t.symbol,
        as_of: t.last_updated_at ?? file.fetched_at,
        best: mine[0] ? { rank: mine[0].rank, address: mine[0].address, share: mine[0].percentage / 100 } : null,
        ranks: mine.map((h) => h.rank),
        own_share: own / 100,
        own_of_top: top ? own / top : 0,
        holders: t.holders.length,
      };
    });
}

// ---------- transfers: Coingecko first, Solana RPC for the rest ----------

type CgTransferRow = { id: string; hash: string; time: number; direction: "in" | "out"; token: string; symbol: string; amount: number; sol: number; wallet: string; counterparty: string; entity: string };
type CgTransferFile = { fetched_at: string; window_days: number; transfers: CgTransferRow[] };

/** One row of a holder's 30-day transfer list. src: Coingecko's wallet transfers, or a Solana RPC flow event Coingecko does not cover. */
export type HolderTransfer = { id: string; t: number; k: FlowKind | "MOVE" | "REDEEM" | "MINT"; amount: number; symbol: string; sol: number; c: string | null; sig: string; src: "coingecko" | "rpc" };

const TRANSFER_MIN_SOL = 1;

let owners: Map<string, string> | null = null;
/** Every attributed Solana wallet and the holder it belongs to. */
function walletOwners(): Map<string, string> {
  owners ??= new Map(
    rows()
      .filter((r) => r.registry_id)
      .flatMap((r) => (onchainEntity(r.registry_id!)?.wallets ?? []).filter((w) => w.kind === "wallet").map((w) => [w.address, r.registry_id!] as [string, string])),
  );
  return owners;
}
const TRANSFER_DAYS = 30;

/**
 * A holder's transfers over the last 30 days, 1 SOL or more: Coingecko's rows first, then every Solana RPC flow event
 * whose transaction Coingecko does not show (stake account moves, moves newer than its last run). No RPC move is dropped.
 */
export function holderTransfers(registryId: string): { rows: HolderTransfer[]; coingecko: number; total: number; at: string | null } | null {
  const cgFile = read<CgTransferFile>("coingecko/transfers.json");
  const flowFile = read<{ fetched_at: string; events: FlowFileEvent[] }>("onchain/flows.json");
  if (!cgFile && !flowFile) return null;
  const end = Math.max(Date.parse(cgFile?.fetched_at ?? "") || 0, Date.parse(flowFile?.fetched_at ?? "") || 0);
  const start = end - TRANSFER_DAYS * 86_400_000;
  const events = (flowFile?.events ?? []).filter((e) => e.fund === registryId && e.time >= start);
  // a stake move is one RPC event; the wallet side Coingecko shows of it stays out
  const stakeSigs = new Set(events.filter((e) => e.type === "STAKE" || e.type === "UNSTAKE").map((e) => e.sig));
  const tickers = new Map(rows().filter((r) => r.registry_id).map((r) => [r.registry_id!, r.ticker ?? r.name]));
  // the same public labels the RPC flow events carry, such as an exchange deposit address
  const known = new Map((flowFile?.events ?? []).filter((e) => e.counterparty && e.counterparty_label).map((e) => [e.counterparty!, e.counterparty_label!]));
  const label = (a: string) => {
    const o = walletOwners().get(a);
    return o ? `${tickers.get(o) ?? o} wallet` : (known.get(a) ?? shortAddress(a));
  };
  // a move between two of the holder's own wallets shows once, from the sending side
  const own = (a: string) => walletOwners().get(a) === registryId;
  const ticker = tickers.get(registryId) ?? registryId;
  const cgRows: HolderTransfer[] = (cgFile?.transfers ?? [])
    .filter((t) => t.entity === registryId && t.time >= start && t.sol >= TRANSFER_MIN_SOL && !stakeSigs.has(t.hash) && !(own(t.counterparty) && t.direction === "in"))
    .map((t) => {
      const move = own(t.counterparty);
      // no counterparty: a liquid staking token burned at its pool for SOL, or minted there
      const pool = !t.counterparty;
      return {
        id: t.id,
        t: t.time,
        k: move ? "MOVE" : pool ? (t.direction === "out" ? "REDEEM" : "MINT") : t.direction === "in" ? "IN" : "OUT",
        amount: t.amount,
        symbol: t.symbol,
        sol: t.sol,
        c: move ? `between ${ticker} wallets` : pool ? `${t.direction === "out" ? "back to" : "from"} the ${t.symbol} pool` : label(t.counterparty),
        sig: t.hash,
        src: "coingecko",
      };
    });
  // an RPC move is replaced only by Coingecko rows that show the same coins reaching or leaving the holder
  const shown = new Set(cgRows.filter((r) => r.k === "IN" || r.k === "OUT").map((r) => r.sig));
  const vnames = new Map(insights().validators.map((v) => [v.vote, v.name]));
  const rpcRows: HolderTransfer[] = events
    .filter((e) => !shown.has(e.sig))
    .map((e) => ({
      id: `${e.sig}:${e.type}`,
      t: e.time,
      k: e.type,
      amount: e.sol,
      symbol: "SOL",
      sol: e.sol,
      c: e.validator
        ? (vnames.get(e.validator) ?? shortAddress(e.validator))
        : e.counterparty_fund
          ? `${tickers.get(e.counterparty_fund) ?? e.counterparty_fund} wallet`
          : (e.counterparty_label ?? (e.counterparty ? shortAddress(e.counterparty) : null)),
      sig: e.sig,
      src: "rpc",
    }));
  const all = [...cgRows, ...rpcRows].sort((a, b) => b.t - a.t);
  return { rows: all, coingecko: cgRows.length, total: all.length, at: cgFile?.fetched_at ?? null };
}

/** Coingecko's share of every holder's 30-day transfer list, for the footer. */
/** A move of at least 10% of a holder's SOL out of its known wallets in one UTC day, still away today: the latest in the flows window. */
export type LargeMove = { day: string; sol: number; transfers: number; addresses: number };
export function largeMove(registryId: string): LargeMove | null {
  const points = read<{ points: { date: string; total_sol: number }[] }>(`onchain/history/${registryId}.json`)?.points ?? [];
  const now = points.at(-1)?.total_sol;
  if (now === undefined) return null;
  const days = new Map<string, FlowFileEvent[]>();
  for (const e of read<{ events: FlowFileEvent[] }>("onchain/flows.json")?.events ?? []) {
    if (e.fund !== registryId || e.type !== "OUT") continue;
    const day = new Date(e.time).toISOString().slice(0, 10);
    days.set(day, [...(days.get(day) ?? []), e]);
  }
  for (const [day, evs] of [...days].sort((a, b) => b[0].localeCompare(a[0]))) {
    const before = points.findLast((p) => p.date < day)?.total_sol;
    const sol = evs.reduce((s, e) => s + e.sol, 0);
    // the total today sits below the total before that day by at least half of what moved, so it has not come back
    if (before && sol >= 0.1 * before && before - now >= sol / 2) return { day, sol, transfers: evs.length, addresses: new Set(evs.map((e) => e.counterparty)).size };
  }
  return null;
}

export function transferCounts(): { coingecko: number; total: number } | null {
  const cgFile = read<CgTransferFile>("coingecko/transfers.json");
  if (!cgFile) return null;
  const flowFile = read<{ events: FlowFileEvent[] }>("onchain/flows.json");
  const ids = new Set([...cgFile.transfers.map((t) => t.entity), ...(flowFile?.events ?? []).map((e) => e.fund)]);
  let coingecko = 0;
  let total = 0;
  for (const id of ids) {
    const h = holderTransfers(id);
    coingecko += h?.coingecko ?? 0;
    total += h?.total ?? 0;
  }
  return { coingecko, total };
}

/** The Coingecko trades the pipeline read, those it valued at the day's price, and those it replaced for being over 2x off. */
export function purchaseChecks(): { trades: number; filled: number; replaced: number } | null {
  const all = Object.values(read<PurchasesFile>("coingecko/purchases.json")?.companies ?? {}).flat();
  if (!all.length) return null;
  return { trades: all.length, filled: all.filter((t) => t[7] === "price").length, replaced: all.filter((t) => t[7] === "fixed").length };
}

/** Inflation rewards paid to each holder's stake accounts, per completed epoch (pipeline/fetch-rewards.ts). */
export type RewardHolder = { sol: number; stake: number; accounts: number; paid: number; rate: number | null };
export type RewardEpoch = { epoch: number; start: string; seconds: number; holders: Record<string, RewardHolder> };
export const rewards = () => read<{ fetched_at: string; epochs: RewardEpoch[] }>("onchain/rewards.json");

/** What the ETFs' stake earned in the last completed epoch, at the Coingecko price. */
export function etfStaking(): { epoch: number; sol: number; usd: number | null } | null {
  const e = rewards()?.epochs[0];
  if (!e) return null;
  const sol = rows()
    .filter((r) => r.kind === "etf" && r.registry_id)
    .reduce((a, r) => a + (e.holders[r.registry_id!]?.sol ?? 0), 0);
  const price = solPrice()?.usd;
  return { epoch: e.epoch, sol, usd: price ? sol * price : null };
}
