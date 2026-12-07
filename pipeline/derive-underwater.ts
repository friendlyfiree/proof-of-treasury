// What the ETFs paid for the SOL they hold. Each fund's arrivals from outside (pipeline/fetch-arrivals.ts) are matched
// against its outflows first in, first out; what is left is still held, priced at Coingecko's daily SOL price on the
// day it arrived. Companies come in with the average cost Coingecko lists for them. The live part, the paper result
// and the share under water, is worked out on the page from the live price.
// Reproduce every figure with: node scripts/check-entry-prices.mjs
import { readdirSync } from "node:fs";
import { isoDay, readJson, writeJson } from "./lib/io.ts";
import type { Flow } from "./fetch-arrivals.ts";

const OUT = "data/derived/underwater.json";
const MIN_COMPANY_SOL = 40_000;
// A 2021 trust converted to an ETF: its SOL was bought long before the fund listed.
const NOT_PRICED: Record<string, string> = { "grayscale-gsol": "a 2021 trust converted to an ETF: its SOL was bought before the fund listed" };

type Reg = { entity_id: string; kind: string; name: string; ticker: string | null };
type Entity = { slot: number; totals: { total_sol: number; lst_sol: number } };
type Company = { id: string; name: string; symbol: string; holdings: { coin: string; amount: number; avg_cost_usd: number | null }[] };

const r4 = (n: number) => Math.round(n * 1e4) / 1e4;
const arrivals = readJson<{ funds: Record<string, { flows: Flow[] }> }>("data/onchain/arrivals.json")?.funds ?? {};
const prices = readJson<{ prices: [string, number][] }>("data/coingecko/sol-price-daily.json")!.prices;
const priceOn = new Map(prices);

/** What is left of the inflows after the outflows, oldest out first: [unix seconds, SOL]. */
export function fifo(flows: Flow[]): { left: [number, number][]; unmatched: number } {
  const left: [number, number][] = [];
  let unmatched = 0;
  for (const [t, sol] of flows) {
    if (sol > 0) left.push([t, sol]);
    else {
      let out = -sol;
      while (out > 0 && left.length) {
        const take = Math.min(out, left[0][1]);
        left[0][1] -= take;
        out -= take;
        if (left[0][1] <= 1e-9) left.shift();
      }
      unmatched += out;
    }
  }
  return { left, unmatched };
}

const byDay = new Map<string, { sol: number; funds: Map<string, number> }>();
const excluded = { trust: 0, lst: 0, rewards: 0, unpriced: 0 };
const perFund: { id: string; ticker: string; held: number; dated: number; avg_entry: number | null }[] = [];
let allSol = 0;
let slot = 0;
for (const f of readdirSync("data/registry/entities").sort()) {
  const reg = readJson<Reg>(`data/registry/entities/${f}`)!;
  if (reg.kind !== "etf") continue;
  const ent = readJson<Entity>(`data/onchain/entities/${reg.entity_id}.json`);
  if (!ent) continue;
  allSol += ent.totals.total_sol;
  slot = Math.max(slot, ent.slot);
  if (reg.entity_id in NOT_PRICED) {
    excluded.trust += ent.totals.total_sol;
    continue;
  }
  excluded.lst += ent.totals.lst_sol;
  const held = ent.totals.total_sol - ent.totals.lst_sol;
  // the newest arrivals still held, never more than the fund holds now
  let room = held;
  const lots = fifo(arrivals[reg.entity_id]?.flows ?? []).left.reverse().map(([t, sol]) => {
    const take = Math.min(sol, room);
    room -= take;
    return [t, take] as const;
  }).filter(([, sol]) => sol > 0);
  excluded.rewards += room;
  // a ticker that two funds share, like Bitwise's BSOL in the US and in Europe, gets what follows it in the fund's id
  const base = reg.ticker ?? reg.name;
  const rest = reg.entity_id.split(`-${base.toLowerCase()}-`)[1];
  const ticker = rest ? `${base} ${rest.toUpperCase()}` : base;
  let dated = 0;
  let cost = 0;
  for (const [t, sol] of lots) {
    const day = isoDay(t * 1000);
    const price = priceOn.get(day);
    if (price === undefined) {
      excluded.unpriced += sol;
      continue;
    }
    dated += sol;
    cost += sol * r4(price);
    const lot = byDay.get(day) ?? { sol: 0, funds: new Map() };
    lot.sol += sol;
    lot.funds.set(ticker, (lot.funds.get(ticker) ?? 0) + sol);
    byDay.set(day, lot);
  }
  perFund.push({ id: reg.entity_id, ticker, held: r4(held), dated: r4(dated), avg_entry: dated ? r4(cost / dated) : null });
}

const lots = [...byDay]
  .sort(([a], [b]) => (a < b ? -1 : 1))
  .map(([date, l]) => ({ date, price: r4(priceOn.get(date)!), sol: r4(l.sol), funds: [...l.funds].sort((a, b) => b[1] - a[1]).map(([t]) => t) }));
const dated = lots.reduce((s, l) => s + l.sol, 0);
const cost = lots.reduce((s, l) => s + l.sol * l.price, 0);
// the entry price below which half the dated SOL arrived
let half = 0;
const median = [...lots].sort((a, b) => a.price - b.price).find((l) => (half += l.sol) >= dated / 2)!.price;

const companies = (readJson<{ companies: Company[] }>("data/coingecko/mnav.json")?.companies ?? [])
  .map((c) => ({ c, h: c.holdings.find((h) => h.coin === "solana") }))
  .filter(({ h }) => h && h.amount >= MIN_COMPANY_SOL && h.avg_cost_usd)
  .map(({ c, h }) => ({ id: c.id, name: c.name, symbol: c.symbol, sol: r4(h!.amount), avg_cost: r4(h!.avg_cost_usd!) }))
  .sort((a, b) => b.sol - a.sol);
const companySol = companies.reduce((s, c) => s + c.sol, 0);
const companyCost = companies.reduce((s, c) => s + c.sol * c.avg_cost, 0);

const reasons = [
  { reason: "Grayscale GSOL", sol: excluded.trust, why: NOT_PRICED["grayscale-gsol"] },
  { reason: "staking rewards", sol: excluded.rewards, why: "SOL held now beyond the arrivals still held: rewards, which cost nothing, and any arrival not seen" },
  { reason: "liquid staking tokens", sol: excluded.lst, why: "tokens, not SOL moved on-chain" },
  { reason: "no price for the day yet", sol: excluded.unpriced, why: "Coingecko's daily price for the arrival day is not out yet" },
].filter((r) => r.sol > 0.00005);

writeJson(OUT, {
  attribution: "Powered by Coingecko API",
  method:
    "SOL that entered each ETF's wallets and stake accounts from outside, matched against what left first in, first out, and priced at Coingecko's daily SOL price on the day it arrived (UTC). Moves between a fund's own accounts are not arrivals.",
  slot,
  price_through: prices.at(-1)![0],
  etf: {
    all_sol: r4(allSol),
    dated_sol: r4(dated),
    avg_entry: r4(cost / dated),
    median_entry: median,
    excluded: reasons.map((r) => ({ ...r, sol: r4(r.sol) })),
    funds: perFund.filter((x) => x.dated > 0).sort((a, b) => b.dated - a.dated),
    lots,
  },
  companies,
  combined: { sol: r4(dated + companySol), avg_entry: r4((cost + companyCost) / (dated + companySol)) },
});
console.log(`${OUT}: ${lots.length} days, ${Math.round(dated).toLocaleString("en-US")} of ${Math.round(allSol).toLocaleString("en-US")} ETF SOL dated, average entry $${(cost / dated).toFixed(2)}; ${companies.length} companies`);
for (const x of perFund) console.log(`  ${x.ticker.padEnd(8)} held ${Math.round(x.held).toString().padStart(9)}  dated ${Math.round(x.dated).toString().padStart(9)}  entry ${x.avg_entry?.toFixed(2) ?? "--"}`);
