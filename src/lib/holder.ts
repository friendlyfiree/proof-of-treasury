import { type ChainRow, chainRows, read } from "@/lib/data";
import { type Status, statusOf } from "@/lib/status";
import type { Transfer } from "@/lib/transfers";

type RegistryWallet = { address: string; role: string; custodian: string | null; label_status: string; confidence: number; evidence: { type: string; description: string; url?: string }[] };
type ChainRegistry = { entity_id: string; name: string; kind: ChainRow["kind"]; ticker: string | null; country?: string | null; disclosure?: { source: string; url: string | null }; wallets: RegistryWallet[]; scope_note?: string; recurring_out?: Recurring };
/** a payment the holder makes on a schedule, such as a custodian fee, so the feed can name it */
export type Recurring = { to: string; label: string; description: string };

export type ChainHolder = {
  id: string;
  name: string;
  ticker: string | null;
  kind: ChainRow["kind"];
  country: string | null;
  coins: (ChainRow & { usd: number | null; price: number | null })[];
  usd: number;
  /** value-weighted share of the disclosed figures found on-chain; null for governments and when no coin has a figure */
  coverage: number | null;
  /** from the value-weighted coverage */
  status: Status;
  /** when every disclosed figure it has is more than 92 days old, the newest of their dates; otherwise null */
  old_as_of: string | null;
  wallets: Map<string, RegistryWallet>;
  transfers: Transfer[];
  /** when the transfers were read, for "3h ago" on a static page */
  transfers_at: number;
  /** how many days back its transfer list reaches */
  transfers_days: number;
  addresses: number;
  recurring: Recurring | null;
  /** what the attributed addresses cover, when they are known to be one part of the holdings */
  scope_note: string | null;
};

/** One holder on Bitcoin and EVM chains: every coin, its addresses with their evidence, and its latest transfers. */
export function chainHolder(id: string): ChainHolder | null {
  const coins = chainRows().rows.filter((r) => r.id === id);
  if (!coins.length) return null;
  const prices = read<{ prices: Record<string, { usd: number | null }> }>("coingecko/mnav.json")?.prices ?? {};
  const priced = coins
    .map((r) => {
      const price = prices[r.coin]?.usd ?? null;
      return { ...r, price, usd: price === null ? null : r.onchain * price };
    })
    .sort((a, b) => (b.usd ?? 0) - (a.usd ?? 0));
  const regs = ["btc", "evm"].map((d) => read<ChainRegistry>(`registry/${d}/${id}.json`)).filter((x): x is ChainRegistry => !!x);
  const wallets = new Map(regs.flatMap((r) => r.wallets.map((w) => [w.address.toLowerCase(), w] as const)));
  const disclosed = priced.filter((r) => r.disclosed && r.price && r.kind !== "government");
  const want = disclosed.reduce((s, r) => s + r.disclosed!.amount * r.price!, 0);
  const coverage = want ? disclosed.reduce((s, r) => s + r.usd!, 0) / want : null;
  const tf = read<{ fetched_at: string; window_days: number; history_days?: number; events: Transfer[] }>("onchain/transfers.json");
  const events = tf?.events ?? [];
  return {
    id,
    name: coins[0].name,
    ticker: coins[0].ticker,
    kind: coins[0].kind,
    country: regs.find((r) => r.country)?.country ?? null,
    coins: priced,
    usd: priced.reduce((s, r) => s + (r.usd ?? 0), 0),
    coverage,
    status: statusOf(coverage),
    old_as_of: disclosed.length > 0 && disclosed.every((r) => r.old) ? disclosed.map((r) => r.disclosed!.as_of).sort().at(-1)! : null,
    wallets,
    transfers_at: tf ? Date.parse(tf.fetched_at) : 0,
    transfers_days: tf ? (tf.history_days ?? tf.window_days) : 30,
    transfers: events.filter((e) => e.id === id && e.chain !== "solana").sort((a, b) => b.time - a.time),
    addresses: new Set(coins.flatMap((r) => r.addresses.map((a) => a.address.toLowerCase()))).size,
    recurring: regs.find((r) => r.recurring_out)?.recurring_out ?? null,
    scope_note: regs.find((r) => r.scope_note)?.scope_note ?? null,
  };
}

/** Every address of the holder was published by the holder itself (issuer evidence), not attributed by our research. */
export const publishedByHolder = (h: ChainHolder) => h.wallets.size > 0 && [...h.wallets.values()].every((w) => w.evidence.some((e) => e.type === "issuer"));

export const chainHolderIds = () => [...new Set(chainRows().rows.map((r) => r.id))];
