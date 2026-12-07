// SOL's circulating supply from Coingecko's /coins/markets, for the share of all SOL held by companies and ETFs.
// Checks it against Coingecko's own market_cap_dominance for the companies (their holdings over circulating supply).
// Writes data/coingecko/supply.json; a failed or odd answer keeps the previous file.
import { ATTRIBUTION, cg, endpoint } from "./lib/coingecko.ts";
import { readJson, writeJson } from "./lib/io.ts";
import { stepNote } from "./lib/step-notes.ts";

const OUT = "data/coingecko/supply.json";
const PARAMS = { vs_currency: "usd", ids: "solana" };

type Market = { id: string; circulating_supply: number | null; total_supply: number | null; max_supply: number | null; market_cap: number | null; last_updated: string };

async function main(): Promise<void> {
  const { body, fetched_at } = await cg<Market[]>("/coins/markets", PARAMS, 30 * 60_000);
  const sol = body.find((m) => m.id === "solana");
  const circulating = sol?.circulating_supply ?? null;
  if (!sol || !circulating || circulating < 4e8 || circulating > 1e9) {
    console.log(`Odd circulating supply (${circulating}), keeping the previous file.`);
    process.exitCode = 1;
    return;
  }
  // the check: companies' SOL over circulating supply should match Coingecko's market_cap_dominance for them
  const treasury = readJson<{ total_holdings: number; market_cap_dominance: number }>("data/coingecko/treasury-solana.json");
  const share = treasury ? (100 * treasury.total_holdings) / circulating : null;
  const check =
    treasury && share !== null
      ? { companies_sol: treasury.total_holdings, share_pct: Number(share.toFixed(4)), market_cap_dominance: treasury.market_cap_dominance, agrees: Math.abs(share - treasury.market_cap_dominance) <= 0.01 }
      : null;
  writeJson(OUT, {
    attribution: ATTRIBUTION,
    source: endpoint("/coins/markets", PARAMS),
    fetched_at,
    coins: {
      solana: { circulating_supply: circulating, total_supply: sol.total_supply, max_supply: sol.max_supply, market_cap: sol.market_cap, last_updated: sol.last_updated },
    },
    check,
  });
  stepNote("market_cap_dominance_check", check ? (check.agrees ? "agrees within 0.01" : `differs: ${check.share_pct} vs ${check.market_cap_dominance}`) : "no treasury file");
  console.log(`SOL circulating ${Math.round(circulating).toLocaleString("en-US")}${check ? `, companies ${check.share_pct.toFixed(2)}% vs dominance ${check.market_cap_dominance} (${check.agrees ? "agrees" : "differs"})` : ""}.`);
}

await main();
