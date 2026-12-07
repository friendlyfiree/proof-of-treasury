// The verify feed: for every holder the site checks, what it reports next to what the chain shows, under Coingecko's
// own entity ids where Coingecko lists the holder. Built from the data files only.
import { chainRows, read, rows, secondReading } from "@/lib/data";
import { STATUS, type Status } from "@/lib/status";

export const SITE = "https://proof-of-treasury.vercel.app";
const CG = "Powered by Coingecko API";
/** The guide's text form with the API page, on every verify answer. */
export const ATTRIBUTION = "Powered by Coingecko API, https://www.coingecko.com/en/api";

export type VerifyHolding = {
  coin: string;
  reported: { amount: number; as_of: string | null; source: string; source_url: string | null; provider?: string } | null;
  onchain: { amount: number | null; read_at: string | null };
  /** the share of the reported figure found at the attributed addresses */
  coverage: number | null;
  /** null for governments: their figure covers all known holdings, so the addresses are compared with it only in part */
  status: Status | null;
  status_label: string | null;
  note?: string;
  /** a second reading of the same addresses through Coingecko's on-chain wallet balances API */
  second_reading:
    | { source: string; provider: string; wallets: number; read: number; agree: number; agree_within: number; read_at: string | null }
    | { source: string; provider: string; amount: number }
    | null;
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
    const mine = Object.values(second?.wallets ?? {}).filter((w) => r.registry_id && w.id === r.registry_id);
    const got = mine.filter((w) => w.cg !== null);
    const within = second?.agree_within_sol ?? 0.001;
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
          coverage: r.coverage,
          status: r.status,
          status_label: STATUS[r.status].label,
          second_reading: mine.length
            ? {
                source: `${WALLET_API}?networks=solana, every attributed wallet (stake accounts are read through Solana RPC only)`,
                provider: CG,
                wallets: mine.length,
                read: got.length,
                agree: got.filter((w) => Math.abs(w.cg! - w.rpc) < within).length,
                agree_within: within,
                read_at: got[0]?.cg_at ?? null,
              }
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
        ? { status: null, status_label: null, note: "A government figure covers all its known holdings, so these addresses are compared with it only in part." }
        : { status: c.status, status_label: STATUS[c.status].label }),
      second_reading: typeof c.coingecko_wallets === "number" ? { source: WALLET_API, provider: CG, amount: c.coingecko_wallets } : null,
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

/** An ETF or ETP by the site's id (Coingecko has no ETF ids), or by its ticker when only one fund uses it. */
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
