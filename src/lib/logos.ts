import "server-only";
import { GOV_FLAGS, flagKey, issuerKey, issuerOf } from "@/lib/brands";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";

let logos: Record<string, { file: string }> | null = null;

function load(): Record<string, { file: string }> {
  const p = join(process.cwd(), "data", "logos.json");
  return existsSync(p) ? (JSON.parse(readFileSync(p, "utf8")) as { logos: Record<string, { file: string }> }).logos : {};
}

/** Icon a validator publishes in its on-chain validator info, stored by fetch-logos. */
export function validatorLogo(vote: string): string | null {
  logos ??= load();
  return logos[`validator-${vote}`]?.file ?? null;
}

/** The flag of a country (ISO 3166-1 alpha-2, lower case), when the logo step has it. */
export function flagLogo(code: string): string | null {
  logos ??= load();
  return logos[flagKey([code])]?.file ?? null;
}

/** The logo of a coin, from Coingecko /coins/markets. */
export function coinLogo(id: string): string | null {
  logos ??= load();
  return logos[`coin-${id}`]?.file ?? null;
}

/** The logo of a liquid staking token, from GeckoTerminal token data. */
export function lstLogo(mint: string): string | null {
  logos ??= load();
  return logos[`lst-${mint}`]?.file ?? null;
}

/**
 * Logo of a holder: its Coingecko real-world asset image where it has one, else the issuer's for a fund, the company's own
 * (from the site on its Coingecko profile), a flag for a government.
 */
export function logoOf(h: { id: string; name: string; kind?: string | null; registry_id?: string | null }): string | null {
  logos ??= load();
  const rwa = logos[`rwa-${h.id}`] ?? (h.registry_id ? logos[`rwa-${h.registry_id}`] : undefined);
  if (rwa) return rwa.file;
  const gov = GOV_FLAGS[h.id] ?? (h.registry_id ? GOV_FLAGS[h.registry_id] : undefined);
  if (gov) return logos[flagKey(gov)]?.file ?? null;
  if (h.kind === "etf") {
    const b = issuerOf(h.name);
    return b ? (logos[issuerKey(b)]?.file ?? null) : null;
  }
  return logos[h.id]?.file ?? (h.registry_id ? logos[h.registry_id]?.file : undefined) ?? null;
}

/** Logo of a Solana fund or company row. */
export const rowLogo = (r: { id: string; name: string; kind: string; issuer?: string | null; coingecko_id?: string | null; registry_id?: string | null }) =>
  logoOf({ id: r.coingecko_id ?? r.id, name: `${r.issuer ?? ""} ${r.name}`, kind: r.kind === "etf" ? "etf" : "treasury_company", registry_id: r.registry_id });
