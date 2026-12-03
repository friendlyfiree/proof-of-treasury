// Pro pass: paid with Solana Pay, checked on Solana. No database.
//
// Every wallet has its own reference key, derived from its address. A payment counts when it carries
// that reference, succeeded, and moved at least the price to the recipient. Anyone can recompute a
// wallet's reference and audit its payments on a block explorer.
import bs58 from "bs58";

export const PRO = {
  recipient: "42VqbY8JghJuf4TcyzaQ9nzQ446W9L3zYTUL3no6XU4y",
  usdcMint: "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v",
  usdc: 1,
  sol: 0.015,
  days: 30,
  label: "Proof of Treasury",
  message: "Pro pass, 30 days",
} as const;

export type PayToken = "USDC" | "SOL";

/** The wallet's reference key: sha256 of a fixed prefix and the address, as a base58 public key. */
export async function proReference(address: string): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(`proof-of-treasury:pro:v1:${address}`));
  return bs58.encode(new Uint8Array(digest));
}

/** Solana Pay transfer request, for wallets that scan a QR code. */
export function payUrl(reference: string, token: PayToken): string {
  const q = [
    `amount=${token === "USDC" ? PRO.usdc : PRO.sol}`,
    token === "USDC" ? `spl-token=${PRO.usdcMint}` : "",
    `reference=${reference}`,
    `label=${encodeURIComponent(PRO.label)}`,
    `message=${encodeURIComponent(PRO.message)}`,
  ].filter(Boolean);
  return `solana:${PRO.recipient}?${q.join("&")}`;
}

export type ProPayment = { sig: string; time: number; token: PayToken; amount: number; payer: string | null };
export type ProStatus = { address: string; reference: string; active: boolean; until: number | null; payments: ProPayment[] };
