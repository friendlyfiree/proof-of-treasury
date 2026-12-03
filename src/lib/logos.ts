import "server-only";
import { GOV_FLAGS, flagKey, issuerKey, issuerOf } from "@/lib/brands";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";

let logos: Record<string, { file: string }> | null = null;

/** Logo of a holder: the issuer's for a fund, the company's own (from the site on its CoinGecko profile), a flag for a government. */
export function logoOf(h: { id: string; name: string; kind?: string | null; registry_id?: string | null }): string | null {
  if (!logos) {
    const p = join(process.cwd(), "data", "logos.json");
    logos = existsSync(p) ? (JSON.parse(readFileSync(p, "utf8")) as { logos: Record<string, { file: string }> }).logos : {};
  }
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
