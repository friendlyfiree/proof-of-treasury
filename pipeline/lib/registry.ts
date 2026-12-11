// Hand-curated entities and their wallets, stored one file per entity: Solana in
// data/registry/entities/<entity_id>.json, Bitcoin in data/registry/btc/, EVM chains in data/registry/evm/.

export const ENTITY_KINDS = ["treasury_company", "etf", "government"] as const;
export const WALLET_ROLES = ["custody", "stake_authority", "withdraw_authority", "deposit", "other", "unclassified"] as const;
export const LABEL_STATUSES = ["manual_verified", "algorithm_found"] as const;
export const EVIDENCE_TYPES = ["filing", "issuer", "onchain", "analyst_note"] as const;

export type Evidence = {
  type: (typeof EVIDENCE_TYPES)[number];
  description: string;
  url?: string;
};

export type Wallet = {
  address: string;
  role: (typeof WALLET_ROLES)[number];
  custodian: string | null;
  label_status: (typeof LABEL_STATUSES)[number];
  /** 0 to 1. How sure we are that this wallet belongs to the entity. */
  confidence: number;
  evidence: Evidence[];
  /** ISO date the wallet was added to the registry. */
  added: string;
  /**
   * Bitcoin only: the holder moves this address's coins on to fresh ones (a cold chain that pays a monthly fee, or a
   * vault the custodian sweeps). Once it is empty, or after a sweep, the daily read follows the coins to the addresses
   * that hold them now.
   */
  follow?: boolean;
};

export type RegistryEntity = {
  entity_id: string;
  name: string;
  kind: (typeof ENTITY_KINDS)[number];
  ticker: string | null;
  /** Chain of the wallets, Solana when missing. */
  chain?: "solana" | "bitcoin" | "evm";
  /** EVM only: Coingecko ids of the coins to read for these addresses (see pipeline/fetch-evm.ts). */
  coins?: string[];
  /** Id in Coingecko /entities/list, null for ETFs (Coingecko does not list them). */
  coingecko_entity_id: string | null;
  /** Where the disclosed holdings come from. */
  disclosure: { source: "coingecko" | "issuer"; url: string | null };
  wallets: Wallet[];
  /**
   * EVM holders of AVAX only: where their AVAX sits on the P-Chain. A P-Chain address (avax1...) that the holder's
   * C-Chain wallets exported to, or a validator (NodeID-...) whose reward owner is the holder's P-Chain wallet. The
   * note says how it is tied to the holder and shows next to it on the holder's page.
   */
  p_chain?: { id: string; note: string }[];
};

const BASE58 = /^[1-9A-HJ-NP-Za-km-z]{32,44}$/;
const BTC = /^(bc1[02-9ac-hj-np-z]{11,71}|[13][1-9A-HJ-NP-Za-km-z]{25,34})$/;
const EVM = /^0x[0-9a-fA-F]{40}$/;
const FORMAT = { solana: [BASE58, "Solana"], bitcoin: [BTC, "Bitcoin"], evm: [EVM, "EVM"] } as const;
const DAY = /^\d{4}-\d{2}-\d{2}$/;
const P_CHAIN = /^(avax1[02-9ac-hj-np-z]{38}|NodeID-[1-9A-HJ-NP-Za-km-z]{30,40})$/;

/** Returns a list of problems, empty when the entity is valid. */
export function validateEntity(e: RegistryEntity, fileId: string): string[] {
  const p: string[] = [];
  const at = (s: string) => p.push(`${fileId}: ${s}`);
  if (e.entity_id !== fileId) at(`entity_id "${e.entity_id}" does not match file name`);
  if (!e.name) at("missing name");
  if (!ENTITY_KINDS.includes(e.kind)) at(`bad kind "${e.kind}"`);
  if (e.disclosure?.source !== "coingecko" && e.disclosure?.source !== "issuer") at("disclosure.source must be coingecko or issuer");
  if (!Array.isArray(e.wallets)) return (at("wallets must be an array"), p);

  const seen = new Set<string>();
  for (const w of e.wallets) {
    const where = `wallet ${w.address}`;
    const [re, label] = FORMAT[e.chain ?? "solana"];
    if (!re.test(w.address)) at(`${where}: not a ${label} address`);
    if (seen.has(w.address)) at(`${where}: listed twice`);
    seen.add(w.address);
    if (!WALLET_ROLES.includes(w.role)) at(`${where}: bad role "${w.role}"`);
    if (!LABEL_STATUSES.includes(w.label_status)) at(`${where}: bad label_status "${w.label_status}"`);
    if (!(w.confidence >= 0 && w.confidence <= 1)) at(`${where}: confidence must be 0 to 1`);
    if (!DAY.test(w.added ?? "")) at(`${where}: added must be YYYY-MM-DD`);
    if (!w.evidence?.length) at(`${where}: needs at least one evidence item`);
    for (const ev of w.evidence ?? []) {
      if (!EVIDENCE_TYPES.includes(ev.type)) at(`${where}: bad evidence type "${ev.type}"`);
      if (!ev.description) at(`${where}: evidence without description`);
    }
  }
  if (e.p_chain?.length && !e.coins?.includes("avalanche-2")) at("p_chain needs the coin avalanche-2");
  for (const [i, pc] of (e.p_chain ?? []).entries()) {
    if (!P_CHAIN.test(pc.id)) at(`p_chain ${i + 1}: "${pc.id}" is not a P-Chain address or NodeID`);
    if (!pc.note?.trim()) at(`p_chain ${i + 1}: needs a note`);
  }
  return p;
}
