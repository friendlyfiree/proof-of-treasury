import { EXPLORER, WHERE } from "@/components/chain/chain-holdings";
import { solscan } from "@/components/ui";
import { chainRows, onchainEntity, row, rows, solPrice } from "@/lib/data";
import { chainHolder, chainHolderIds } from "@/lib/holder";
import { logoOf, rowLogo } from "@/lib/logos";
import { LIVE_EVM } from "@/lib/live-read";
import { coinLabel } from "@/lib/mnav";
import { STAKE_POOLS } from "@/lib/stake-pools";
import { type LeftSince, type Status, statusOf } from "@/lib/status";

/**
 * A proof receipt: what a holder reports next to what we found, added up from addresses anyone can open.
 * One section per coin, built from the same data as the entity page, nothing new is computed here.
 */

export type ReceiptAddress = { address: string; amount: number; note: string; href: string };
export type ReceiptSection = {
  coin: string;
  unit: string;
  chain: string;
  where: string;
  disclosed: { amount: number; as_of: string | null; label: string; url: string | null } | null;
  groups: { label: string; count: number | null; amount: number }[];
  top: ReceiptAddress[];
  more: number;
  total: number;
  coverage: number | null;
  status: Status;
  /** the disclosed figure is more than 92 days older than our read */
  old: boolean;
  /** what the addresses held on the figure's date, when the coins short of it today left later */
  left_since?: LeftSince | null;
  price: number | null;
  read_at: string;
  at: string | null;
  /** what the browser re-reads for VERIFY LIVE: every address of the section, plus each liquid staking token account */
  check: { chain: "solana" | "bitcoin" | "evm"; addresses: string[]; lst: LiveLst[] } | null;
};
/** One LST token account. Pool tokens get their rate re-read live; any other LST keeps the daily Coingecko rate, shown as such. */
export type LiveLst = { account: string; owner: string; mint: string; symbol: string; amount: number; rate: number; pool: string | null; rate_at: string };
export type Verdict = Status | "custody";
export type Receipt = {
  id: string;
  name: string;
  ticker: string | null;
  kind: "etf" | "treasury_company" | "government";
  logo: string | null;
  sections: ReceiptSection[];
  usd: number | null;
  coverage: number | null;
  verdict: Verdict;
  /** the newest disclosed date when every figure is more than 92 days old: shown next to the verdict */
  old_as_of: string | null;
  /** for a holder with one coin: see ReceiptSection.left_since */
  left_since: LeftSince | null;
  number: string;
  issued: string | null;
  addresses: number;
};

const CHAIN: Record<string, string> = {
  bitcoin: "Bitcoin",
  ethereum: "Ethereum",
  "worldcoin-wld": "Ethereum, Optimism, World Chain",
  "avalanche-2": "Avalanche",
  binancecoin: "BNB Chain",
  hyperliquid: "Hyperliquid",
  rain: "Arbitrum",
  tether: "Ethereum",
  "usd-coin": "Ethereum",
};
const TOP = 5;
const desc = (a: { amount: number }, b: { amount: number }) => b.amount - a.amount;

/** Governments hold coins in custody and disclose nothing to compare; a holder whose every figure is 0 reports zero. */
export function verdictOf(kind: Receipt["kind"], coverage: number | null, sections: ReceiptSection[] = []): Verdict {
  if (kind === "government") return "custody";
  const figures = sections.filter((s) => s.disclosed);
  if (coverage === null && figures.length && figures.every((s) => s.disclosed!.amount === 0)) return "zero";
  return statusOf(coverage);
}

/** The stamp's words for a reported zero name the coin: "Reports 0 SOL". */
export const zeroUnit = (r: Receipt) => r.sections.find((s) => s.disclosed?.amount === 0)?.unit ?? null;

/** The newest disclosed date when every figure the holder discloses is more than 92 days old, else null. */
export function oldAsOf(sections: ReceiptSection[]): string | null {
  const compared = sections.filter((s) => s.disclosed);
  if (!compared.length || !compared.every((s) => s.old)) return null;
  return compared.map((s) => s.disclosed!.as_of ?? "").sort().at(-1) || null;
}

function solSection(id: string): ReceiptSection | null {
  const r = row(id);
  const oc = r?.registry_id ? onchainEntity(r.registry_id) : null;
  if (!r || !oc) return null;
  // registry stake accounts also appear in the wallet list: plain wallets only from there, each address once
  const plain = oc.wallets.filter((w) => w.kind === "wallet");
  const seen = new Set<string>();
  const all = [
    ...oc.stake_accounts.map((s) => ({ address: s.address, amount: s.sol, note: "stake account" })),
    ...plain.map((w) => ({ address: w.address, amount: w.sol, note: "wallet" })),
  ]
    .filter((a) => a.amount > 0 && !seen.has(a.address) && !!seen.add(a.address))
    .sort(desc);
  return {
    coin: "solana",
    unit: "SOL",
    chain: "Solana",
    where: "SOL in wallets, stake accounts and liquid staking tokens.",
    disclosed: r.disclosed ? { amount: r.disclosed.sol, as_of: r.disclosed.as_of, label: r.disclosed.source_label, url: r.disclosed.source_url } : null,
    groups: [
      { label: "Stake accounts", count: oc.stake_account_count, amount: oc.stake_sol },
      { label: "Wallets", count: plain.length, amount: oc.wallet_sol },
      ...(oc.lst_sol ? [{ label: "Liquid staking tokens", count: null, amount: oc.lst_sol }] : []),
    ],
    top: all.slice(0, TOP).map((a) => ({ ...a, href: solscan(a.address) })),
    more: Math.max(0, all.length - TOP),
    total: oc.total_sol,
    coverage: r.coverage,
    status: r.status,
    old: r.old,
    left_since: r.left_since,
    price: solPrice()?.usd ?? null,
    read_at: `Solana slot ${oc.slot.toLocaleString("en-US")}`,
    at: oc.fetched_at,
    check: {
      chain: "solana",
      addresses: [...new Set([...oc.stake_accounts.map((a) => a.address), ...plain.map((w) => w.address)])],
      lst: (oc.lst_holdings ?? [])
        .filter((h) => h.sol_per_token !== null)
        .map((h) => ({ account: h.token_account, owner: h.owner, mint: h.mint, symbol: h.symbol, amount: h.amount, rate: h.sol_per_token!, pool: STAKE_POOLS[h.mint] ?? null, rate_at: oc.lst_valuation?.fetched_at ?? oc.fetched_at })),
    },
  };
}

function chainSections(id: string): ReceiptSection[] {
  const h = chainHolder(id);
  if (!h) return [];
  const meta = chainRows();
  return h.coins.map((c) => {
    const addrs = c.addresses.filter((a) => a.amount > 0).sort(desc);
    const link = EXPLORER[c.coin] ?? ((a: string) => `https://etherscan.io/address/${a}`);
    return {
      coin: c.coin,
      unit: coinLabel(c.coin),
      chain: CHAIN[c.coin] ?? c.coin,
      where: WHERE[c.coin] ?? "",
      disclosed: c.disclosed
        ? { amount: c.disclosed.amount, as_of: c.disclosed.as_of, label: c.disclosed.source === "coingecko" ? "Coingecko public treasury data" : c.disclosed.via ? `Issuer figure via ${c.disclosed.via}` : h.kind === "etf" ? "Issuer figure" : "Company's own figure", url: c.disclosed.source_url }
        : null,
      groups: [{ label: "Attributed addresses", count: c.addresses.length, amount: c.onchain }],
      top: addrs.slice(0, TOP).map((a) => ({ ...a, note: "address", href: link(a.address) })),
      more: Math.max(0, addrs.length - TOP),
      total: c.onchain,
      coverage: h.kind === "government" ? null : c.coverage,
      status: c.status,
      old: c.old,
      price: c.price,
      read_at: c.coin === "bitcoin" && meta.btc_block ? `Bitcoin block ${meta.btc_block.toLocaleString("en-US")}` : `${CHAIN[c.coin] ?? c.coin}, daily read`,
      at: meta.fetched_at,
      check: c.coin === "bitcoin" ? { chain: "bitcoin" as const, addresses: c.addresses.map((a) => a.address), lst: [] } : LIVE_EVM[c.coin] ? { chain: "evm" as const, addresses: c.addresses.map((a) => a.address), lst: [] } : null,
    };
  });
}

export function receipt(id: string): Receipt | null {
  const r = row(id);
  const h = chainHolder(id);
  const sol = solSection(id);
  const sections = [...(sol ? [sol] : []), ...chainSections(id)];
  if (!sections.length) return null;
  const kind: Receipt["kind"] = h?.kind ?? (r?.kind === "etf" ? "etf" : "treasury_company");
  // value-weighted across coins, the same way the proof map weighs a holder
  const priced = sections.filter((s) => s.disclosed && s.price);
  const want = priced.reduce((t, s) => t + s.disclosed!.amount * s.price!, 0);
  const coverage = kind === "government" || !want ? null : priced.reduce((t, s) => t + s.total * s.price!, 0) / want;
  const usd = sections.some((s) => s.price) ? sections.reduce((t, s) => t + s.total * (s.price ?? 0), 0) : null;
  const issued = sections.map((s) => s.at).filter((x): x is string => !!x).sort().at(-1) ?? null;
  const name = r?.name ?? h!.name;
  const ticker = r?.ticker ?? h?.ticker ?? null;
  return {
    id,
    name,
    ticker,
    kind,
    logo: r ? rowLogo(r) : logoOf(h!),
    sections,
    usd,
    coverage,
    verdict: verdictOf(kind, coverage, sections),
    old_as_of: kind === "government" ? null : oldAsOf(sections),
    left_since: sections.length === 1 ? (sections[0].left_since ?? null) : null,
    number: `POT-${(issued ?? "").slice(0, 10).replace(/-/g, "")}-${(ticker ?? id).toUpperCase().replace(/[^A-Z0-9]/g, "")}`,
    issued,
    // EVM addresses repeat across coins: the holder counts each once
    addresses: (sol ? sol.groups.reduce((u, g) => u + (g.count ?? 0), 0) : 0) + (h?.addresses ?? 0),
  };
}

/** Every holder with addresses we read: Solana funds and companies with a registry entry, and every Bitcoin and EVM holder. */
let ids: string[] | null = null;
export function receiptIds(): string[] {
  if (ids) return ids;
  const sol = rows()
    .filter((r) => r.registry_id && onchainEntity(r.registry_id))
    .map((r) => r.id);
  ids = [...new Set([...sol, ...chainHolderIds()])];
  return ids;
}

/** Next to a company's Cushion: how much of each reported coin is at its addresses, and for SOL how much is in active stake accounts and in liquid staking tokens. */
export type ChainCheck = { coin: string; unit: string; coverage: number | null; staked: number | null; lst: number | null };
export function chainChecks(companyIds: string[]): Record<string, ChainCheck[]> {
  const have = new Set(receiptIds());
  return Object.fromEntries(
    companyIds
      .filter((id) => have.has(id))
      .map((id) => {
        const reg = row(id)?.registry_id;
        const oc = reg ? onchainEntity(reg) : null;
        const staked = oc?.staked_share ?? null;
        const lst = oc?.total_sol ? oc.lst_sol / oc.total_sol : null;
        const sol = (s: ReceiptSection) => s.coin === "solana";
        return [id, (receipt(id)?.sections ?? []).map((s) => ({ coin: s.coin, unit: s.unit, coverage: s.coverage, staked: sol(s) ? staked : null, lst: sol(s) && lst ? lst : null }))];
      }),
  );
}
