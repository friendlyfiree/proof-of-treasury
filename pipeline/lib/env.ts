import { existsSync, readFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";

// Load .env from the project root if present; real env vars win.
if (existsSync(".env")) process.loadEnvFile(".env");

function fromConfigFile(name: string): string | undefined {
  const p = join(homedir(), ".config", name);
  return existsSync(p) ? readFileSync(p, "utf8").trim() : undefined;
}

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

export function heliusKey(): string {
  const key = process.env.HELIUS_API_KEY?.trim() || fromConfigFile("helius_key");
  if (!key) throw new Error("Missing HELIUS_API_KEY (see .env.example)");
  return key;
}
