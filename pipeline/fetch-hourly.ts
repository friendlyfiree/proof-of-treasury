// Hourly USD prices for the coins in the transfer feed, last 32 days, so every transfer is valued at
// the price of its own hour (CoinGecko returns hourly points for ranges between 2 and 90 days).
// Writes data/coingecko/hourly.json. Stablecoins are valued at 1 USD and not fetched.
import { ATTRIBUTION, cg, endpoint } from "./lib/coingecko.ts";
import { readJson, writeJson } from "./lib/io.ts";

const OUT = "data/coingecko/hourly.json";
const COINS = ["solana", "bitcoin", "ethereum", "avalanche-2"];
const DAYS = 32;

async function main(): Promise<void> {
  const prices: Record<string, [number, number][]> = {};
  for (const coin of COINS) {
    try {
      const { body } = await cg<{ prices: [number, number][] }>(`/coins/${coin}/market_chart`, { vs_currency: "usd", days: String(DAYS) }, 30 * 60_000);
      // one point per hour, rounded, enough for a transfer's value
      prices[coin] = body.prices.map(([ms, usd]) => [Math.round(ms / 1000), Number(usd.toPrecision(6))]);
    } catch (err) {
      console.log(`${coin}: ${(err as Error).message.slice(0, 120)}`);
    }
  }
  if (!Object.keys(prices).length) {
    console.log("No hourly prices fetched, keeping the previous file.");
    return;
  }
  const prev = readJson<{ prices: Record<string, [number, number][]> }>(OUT);
  writeJson(OUT, {
    attribution: ATTRIBUTION,
    source: endpoint("/coins/{coin}/market_chart", { vs_currency: "usd", days: String(DAYS) }),
    fields: ["unix seconds", "usd"],
    fetched_at: new Date().toISOString(),
    prices: { ...prev?.prices, ...prices },
  });
  console.log(`Hourly prices: ${Object.entries(prices).map(([c, p]) => `${c} ${p.length}`).join(", ")}.`);
}

await main();
