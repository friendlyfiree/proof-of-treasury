// The verify feed: for every holder the site checks, what it reports next to what the chain shows, under Coingecko's
// own entity ids where Coingecko lists the holder. Built from the data files only.
import { chainRows, holderTransfers, onchainEntity, read, rows, secondReading } from "@/lib/data";
import { coinLabel } from "@/lib/mnav";
import { type FeedStatus, STATUS, type Status, feedStatus, leftSinceNote } from "@/lib/status";

export const SITE = "https://proof-of-treasury.vercel.app";
const CG = "Powered by Coingecko API";
/** The guide's text form with the API page, on every verify answer. */
export const ATTRIBUTION = "Powered by Coingecko API, https://www.coingecko.com/en/api";

// the labels the status field was first published with
const FEED_LABEL: Record<FeedStatus, string> = {
  matches: "Matches disclosure",
  above: "Above disclosure",
  partial: "Partly found",
  not_found: "Not yet found on-chain",
  stale: "Old disclosure",
  no_figure: "No disclosed figure",
};
const statusFields = (s: Status, old: boolean, unit: string) => {
  const feed = feedStatus(s, old);
  return { status: feed, status_label: FEED_LABEL[feed], result: s, result_label: s === "zero" ? `${STATUS.zero.label} ${unit}` : STATUS[s].label, reported_old: old };
};

export type VerifyHolding = {
  coin: string;
  reported: { amount: number; as_of: string | null; source: string; source_url: string | null; provider?: string } | null;
  onchain: { amount: number | null; read_at: string | null };
  /** the on-chain figure that coverage divides by, with its date: it can differ from onchain.amount, which is the latest reading */
  comparison?: { amount: number; as_of: string | null; method: string } | null;
  /** the share of the reported figure found at the attributed addresses */
  coverage: number | null;
  /** null for governments: their figure covers all known holdings, so the addresses are compared with it only in part */
  status: FeedStatus | null;
  status_label: string | null;
  /** the comparison alone, whatever the age of the reported figure (status says stale for any result against an old figure) */
  result: Status | null;
  result_label: string | null;
  /** the reported figure is more than 92 days older than the on-chain read */
  reported_old: boolean | null;
  note?: string;
  /** where the on-chain amount comes from, address by address: Coingecko's on-chain wallet balances API, checked by RPC; null for Bitcoin */
  reading: Reading | null;
  /** Solana only: the 30-day transfer list on the holder page, how many rows Coingecko's wallet transfers gave and how many Solana RPC */
  transfers?: { window_days: number; min_sol: number; total: number; coingecko: number; rpc: number; source: string; read_at: string | null };
};

/** reading: the one that counts for that address; reason: why RPC counts when it does. */
export type AddressReading = { address: string; reading: "coingecko" | "rpc" | "p-chain"; reason: string | null; coingecko: number | null; rpc: number | null };

export type Reading = {
  source: string;
  provider: string;
  check: string;
  /** Coingecko and RPC agree when they differ by less than this, in the coin */
  agree_within: number;
  read_at: string | null;
  /** how many addresses count the Coingecko reading and how many the RPC one */
  coingecko: number;
  rpc: number;
  /** AVAX only: P-Chain addresses and validators, read from Avalanche's P-Chain APIs */
  p_chain?: number;
  addresses: AddressReading[];
};

export type VerifyEntry = {
  id: string;
  name: string;
  kind: "etf" | "company" | "government";
  ticker: string | null;
  coingecko_id: string | null;
  page: string;
  feed: string;
  holdings: VerifyHolding[];
};

const WALLET_API = "/onchain/wallets/{address}/balances";
// Stablecoins and other tokens are compared to the millionth, as the pipeline does; native coins to 0.01.
const TOKENS = new Set(["tether", "usd-coin", "worldcoin-wld", "rain"]);

function summarize(addresses: AddressReading[], r: Omit<Reading, "provider" | "coingecko" | "rpc" | "addresses">): Reading {
  const coingecko = addresses.filter((a) => a.reading === "coingecko").length;
  const pChain = addresses.filter((a) => a.reading === "p-chain").length;
  return { ...r, provider: CG, coingecko, rpc: addresses.length - coingecko - pChain, ...(pChain ? { p_chain: pChain } : {}), addresses };
}

/** The Coingecko entity id of a holder checked on Bitcoin or an EVM chain, from its registry file. */
function chainCgId(id: string): string | null {
  for (const dir of ["btc", "evm"]) {
    const r = read<{ coingecko_entity_id?: string | null }>(`registry/${dir}/${id}.json`);
    if (r) return r.coingecko_entity_id ?? null;
  }
  return null;
}

export function feedPath(e: Pick<VerifyEntry, "id" | "kind" | "coingecko_id">): string {
  return e.kind === "etf" ? `/api/verify/etf/${e.id}` : `/api/verify/${e.coingecko_id ?? e.id}`;
}

export function verifyEntries(): VerifyEntry[] {
  const second = secondReading();
  const solAt = read<{ fetched_at: string }>("onchain/summary.json")?.fetched_at ?? null;
  const btcAt = read<{ fetched_at: string }>("onchain/btc.json")?.fetched_at ?? null;
  const evmAt = read<{ fetched_at: string }>("onchain/evm.json")?.fetched_at ?? null;
  const byId = new Map<string, VerifyEntry>();
  const solRegistry = new Map<string, string>(); // registry id -> page id

  for (const r of rows()) {
    const oc = r.registry_id ? onchainEntity(r.registry_id) : null;
    const wallets: AddressReading[] = (oc?.wallets ?? [])
      .filter((w) => w.reading)
      .map((w) => ({ address: w.address, reading: w.reading!.source, reason: w.reading!.reason, coingecko: w.reading!.coingecko_sol, rpc: w.reading!.rpc_sol }));
    byId.set(r.id, {
      id: r.id,
      name: r.name,
      kind: r.kind,
      ticker: r.ticker,
      coingecko_id: r.coingecko_id,
      page: `${SITE}/entity/${r.id}`,
      feed: "",
      holdings: [
        {
          coin: "solana",
          reported: r.disclosed
            ? {
                amount: r.disclosed.sol,
                as_of: r.disclosed.as_of || null,
                source: r.disclosed.source_label,
                source_url: r.disclosed.source_url || null,
                ...(r.kind === "company" ? { provider: CG } : {}),
              }
            : null,
          onchain: { amount: r.onchain_sol, read_at: solAt },
          // the on-chain figure coverage divides by: the first daily snapshot within 2 days after the report, else the latest reading
          comparison:
            r.compared_sol === null
              ? null
              : {
                  amount: r.compared_sol,
                  as_of: r.compared_on ?? solAt,
                  method: r.compared_on ? "first daily snapshot within 2 days after the reported date" : "latest reading",
                },
          coverage: r.coverage,
          ...statusFields(r.status, r.old, "SOL"),
          ...(r.left_since ? { note: leftSinceNote(r.left_since) } : {}),
          ...(() => {
            const ht = r.registry_id ? holderTransfers(r.registry_id) : null;
            return ht
              ? {
                  transfers: {
                    window_days: 30,
                    min_sol: 1,
                    total: ht.total,
                    coingecko: ht.coingecko,
                    rpc: ht.total - ht.coingecko,
                    source: "/onchain/networks/solana/wallets/{address}/transfers, Solana RPC for the moves it does not show",
                    read_at: ht.at,
                  },
                }
              : {};
          })(),
          reading: oc
            ? summarize(wallets, {
                source: `${WALLET_API}, native SOL and liquid staking tokens of every attributed wallet; the SOL of its stake accounts is read the same way`,
                check: "Solana RPC",
                agree_within: second?.agree_within_sol ?? 0.01,
                read_at: oc?.wallets.find((w) => w.reading?.coingecko_at)?.reading?.coingecko_at ?? null,
              })
            : null,
        },
      ],
    });
    if (r.registry_id) solRegistry.set(r.registry_id, r.id);
  }

  for (const c of chainRows().rows) {
    const holding: VerifyHolding = {
      coin: c.coin,
      reported: c.disclosed
        ? {
            amount: c.disclosed.amount,
            as_of: c.disclosed.as_of,
            source: c.disclosed.source === "coingecko" ? "Coingecko" : (c.disclosed.via ?? "Issuer"),
            source_url: c.disclosed.source_url,
            ...(c.disclosed.source === "coingecko" ? { provider: CG } : {}),
          }
        : null,
      onchain: { amount: c.onchain, read_at: c.coin === "bitcoin" ? btcAt : evmAt },
      coverage: c.coverage,
      ...(c.kind === "government"
        ? { status: null, status_label: null, result: null, result_label: null, reported_old: null, note: "A government figure covers all its known holdings, so these addresses are compared with it only in part." }
        : statusFields(c.status, c.old, coinLabel(c.coin))),
      reading:
        c.coin === "bitcoin" || !c.addresses.some((a) => a.source)
          ? null
          : summarize(
              c.addresses.map((a) => ({ address: a.address, reading: a.source ?? "rpc", reason: a.reason ?? null, coingecko: a.coingecko ?? null, rpc: a.rpc ?? null })),
              { source: WALLET_API, check: "EVM RPC", agree_within: TOKENS.has(c.coin) ? 0.000001 : 0.01, read_at: evmAt },
            ),
    };
    const pageId = solRegistry.get(c.id) ?? c.id;
    const e = byId.get(pageId);
    if (e) {
      e.holdings.push(holding);
      continue;
    }
    byId.set(pageId, {
      id: pageId,
      name: c.name,
      kind: c.kind === "treasury_company" ? "company" : c.kind,
      ticker: c.ticker,
      coingecko_id: chainCgId(c.id),
      page: `${SITE}/entity/${pageId}`,
      feed: "",
      holdings: [holding],
    });
  }

  return [...byId.values()].map((e) => ({ ...e, feed: `${SITE}${feedPath(e)}` }));
}

/** A company or government by its Coingecko entity id, or by the site's id when Coingecko does not list it. */
export function verifyById(id: string): VerifyEntry | null {
  const all = verifyEntries().filter((e) => e.kind !== "etf");
  return all.find((e) => e.coingecko_id === id) ?? all.find((e) => e.id === id && !e.coingecko_id) ?? null;
}

/** An ETF or ETP by the site's id (Coingecko's Public Treasury data covers companies and governments, not ETFs), or by its ticker when only one fund uses it. */
export function verifyEtf(id: string): VerifyEntry | null {
  const etfs = verifyEntries().filter((e) => e.kind === "etf");
  const byTicker = etfs.filter((e) => e.ticker?.toLowerCase() === id.toLowerCase());
  return etfs.find((e) => e.id === id) ?? (byTicker.length === 1 ? byTicker[0] : null);
}

/** The verify feed path of one holder page, or null when the site does not check it. */
export function feedFor(id: string): string | null {
  const e = verifyEntries().find((x) => x.id === id);
  return e ? feedPath(e) : null;
}
