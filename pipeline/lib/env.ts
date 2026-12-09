import { existsSync, readFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";

// Load .env from the project root if present; real env vars win.
if (existsSync(".env")) process.loadEnvFile(".env");

function fromConfigFile(name: string): string | undefined {
  const p = join(homedir(), ".config", name);
  return existsSync(p) ? readFileSync(p, "utf8").trim() : undefined;
}

/** Keys of the ETF market sources. Optional: without one, that source is skipped and its last answer kept. */
export const sosovalueKey = () => process.env.SOSOVALUE_API_KEY?.trim() || fromConfigFile("sosovalue_key");
export const alphaVantageKey = () => process.env.ALPHAVANTAGE_API_KEY?.trim() || fromConfigFile("alphavantage_key");

export type CoinGeckoPlan = "pro" | "demo";

export function coingeckoConfig(): { plan: CoinGeckoPlan; key: string } {
  const plan = (process.env.COINGECKO_API_PLAN?.trim() || "demo").toLowerCase();
  if (plan !== "pro" && plan !== "demo") {
    throw new Error(`COINGECKO_API_PLAN must be "pro" or "demo", got "${plan}"`);
  }
  const key = process.env.COINGECKO_API_KEY?.trim() || fromConfigFile("coingecko_key");
  if (!key) throw new Error("Missing COINGECKO_API_KEY (see .env.example)");
  return { plan, key };
}

export const PUBLIC_SOLANA_RPC = "https://api.mainnet-beta.solana.com";

/** The configured Solana RPC: SOLANA_RPC_URL (any mainnet RPC URL), else the older key-only setting. */
export function primaryRpcUrl(get: (name: string) => string | undefined = (n) => process.env[n]?.trim()): string | null {
  const url = get("SOLANA_RPC_URL");
  if (url) return url;
  const key = get("HELIUS_API_KEY");
  return key ? `https://mainnet.helius-rpc.com/?api-key=${key}` : null;
}

/**
 * Solana RPC endpoints in the order they are tried: the configured RPC, then the backup when one is set. With neither,
 * the public endpoint, which is slower and refuses some heavy calls.
 */
export function solanaProviders(): { name: "primary" | "backup" | "public"; url: string }[] {
  const primary = primaryRpcUrl((n) => process.env[n]?.trim() || (n === "HELIUS_API_KEY" ? fromConfigFile("helius_key") : undefined));
  const backup = process.env.SOLANA_RPC_BACKUP_URL?.trim() || fromConfigFile("backup_rpc_url");
  const list = [
    ...(primary ? [{ name: "primary" as const, url: primary }] : []),
    ...(backup ? [{ name: "backup" as const, url: backup }] : []),
  ];
  return list.length ? list : [{ name: "public", url: PUBLIC_SOLANA_RPC }];
}

/** "configured" when a Solana RPC URL is set, "public" when only the public endpoint is used. Never the URL. */
export const rpcSource = (): "configured" | "public" => (solanaProviders()[0].name === "public" ? "public" : "configured");
