// Every reported purchase and sale of BTC, ETH, SOL and AVAX by the treasury companies in the mNAV Lab,
// plus weekly coin prices, for the purchase history chart. Writes data/coingecko/purchases.json.
// CoinGecko sometimes reports 0 USD for a transaction: those are valued at that day's coin price.
import { ATTRIBUTION, cg, endpoint } from "./lib/coingecko.ts";
import { readJson, writeJson } from "./lib/io.ts";

const OUT = "data/coingecko/purchases.json";
const COINS = ["bitcoin", "ethereum", "solana", "avalanche-2"] as const;
const SINCE = Date.UTC(2019, 0, 1);

type Tx = {
  date: number;
  source_url: string;
  coin_id: string;
  type: string;
  holding_net_change: number;
  transaction_value_usd: number;
  holding_balance: number;
};
/** [day, coin, type, amount (+ buy, - sell), balance after, value USD, price USD, value source, source URL] */
type Row = [string, string, string, number, number, number | null, number | null, "cg" | "price" | null, string];

const day = (ms: number) => new Date(ms).toISOString().slice(0, 10);
const problems: string[] = [];

async function dailyPrices(coin: string): Promise<Map<string, number>> {
  const { body } = await cg<{ prices: [number, number][] }>(`/coins/${coin}/market_chart`, { vs_currency: "usd", days: "max", interval: "daily" }, 6 * 3600_000);
  return new Map(body.prices.map(([ms, usd]) => [day(ms), usd]));
}

async function history(id: string, coins: string[]): Promise<Tx[]> {
  const out: Tx[] = [];
  for (const coin of coins) {
    for (let page = 1; page < 20; page++) {
      try {
        const { body } = await cg<{ transactions: Tx[] }>(`/public_treasury/${id}/transaction_history`, { coin_ids: coin, per_page: 100, page });
        out.push(...body.transactions);
        if (body.transactions.length < 100) break;
      } catch (err) {
        if (!/404/.test((err as Error).message)) problems.push(`${id} ${coin} page ${page}: ${(err as Error).message.slice(0, 120)}`);
        break;
      }
    }
  }
  return out;
}

async function main(): Promise<void> {
  const mnav = readJson<{ companies: { id: string; holdings: { coin: string }[] }[] }>("data/coingecko/mnav.json");
  if (!mnav) throw new Error("Run fetch:mnav first");

  const prices = new Map<string, Map<string, number>>();
  for (const c of COINS) prices.set(c, await dailyPrices(c));

  const companies: Record<string, Row[]> = {};
  let txCount = 0;
  let priced = 0;
  for (const c of mnav.companies) {
    const coins = COINS.filter((coin) => c.holdings.some((h) => h.coin === coin));
    if (!coins.length) continue;
    const txs = await history(c.id, coins);
    if (!txs.length) continue;
    companies[c.id] = txs
      .sort((a, b) => a.date - b.date)
      .map((t): Row => {
        const d = day(t.date);
        const amount = Math.abs(t.holding_net_change);
        const sign = t.type === "sell" ? -1 : 1;
        const p = prices.get(t.coin_id)?.get(d) ?? null;
        const fromCg = t.transaction_value_usd > 0;
        const value = fromCg ? t.transaction_value_usd : p !== null ? amount * p : null;
        if (!fromCg && value !== null) priced++;
        return [d, t.coin_id, t.type, sign * amount, t.holding_balance, value, value !== null && amount > 0 ? value / amount : null, fromCg ? "cg" : value !== null ? "price" : null, t.source_url];
      });
    txCount += txs.length;
  }

  // weekly prices since 2019, enough for the chart
  const weekly: Record<string, [string, number][]> = {};
  for (const [coin, byDay] of prices) {
    weekly[coin] = [...byDay.entries()].filter(([d]) => Date.parse(d) >= SINCE && new Date(d).getUTCDay() === 1).sort(([a], [b]) => a.localeCompare(b));
  }

  const prev = readJson<{ companies: Record<string, unknown> }>(OUT);
  if (!Object.keys(companies).length && prev) {
    console.log("No transactions fetched, keeping the previous file.");
    return;
  }
  writeJson(OUT, {
    attribution: ATTRIBUTION,
    sources: [endpoint("/public_treasury/{entity_id}/transaction_history", { coin_ids: "{coin}" }), endpoint("/coins/{coin}/market_chart", { vs_currency: "usd", days: "max", interval: "daily" })],
    fields: ["day", "coin", "type", "amount", "balance_after", "value_usd", "price_usd", "value_source (cg: CoinGecko, price: amount x that day's price)", "source_url"],
    fetched_at: new Date().toISOString(),
    companies,
    weekly_prices: weekly,
  });
  console.log(`Purchases: ${Object.keys(companies).length} companies, ${txCount} transactions, ${priced} valued at the day's price.`);
  if (problems.length) console.log(`Problems (${problems.length}):\n- ${problems.slice(0, 10).join("\n- ")}`);
}

await main();
