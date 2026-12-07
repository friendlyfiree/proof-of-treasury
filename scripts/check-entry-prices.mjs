// Recomputes data/derived/underwater.json from the files it is built from, and prints the live figures the ETF page
// shows for a given SOL price. Usage: node scripts/check-entry-prices.mjs [sol price, default the last daily price]
import { readdirSync, readFileSync } from "node:fs";

const read = (p) => JSON.parse(readFileSync(p, "utf8"));
const out = read("data/derived/underwater.json");
const funds = read("data/onchain/arrivals.json").funds;
const daily = read("data/coingecko/sol-price-daily.json").prices;
const price = Object.fromEntries(daily);
const r4 = (n) => Math.round(n * 1e4) / 1e4;
const problems = [];
const same = (what, a, b, tol = 1e-6) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b)) || problems.push(`${what}: file ${a}, recomputed ${b}`);

// 1. Per fund: arrivals minus outflows, oldest out first, never more than the SOL held now (wallets and stake accounts).
const days = {};
let all = 0;
for (const f of readdirSync("data/registry/entities")) {
  const reg = read(`data/registry/entities/${f}`);
  if (reg.kind !== "etf") continue;
  const ent = read(`data/onchain/entities/${reg.entity_id}.json`);
  all += ent.totals.total_sol;
  if (reg.entity_id === "grayscale-gsol") continue;
  const queue = [];
  for (const [t, sol] of funds[reg.entity_id]?.flows ?? []) {
    if (sol > 0) queue.push({ t, sol });
    else for (let rest = -sol; rest > 0 && queue.length; ) {
      const take = Math.min(rest, queue[0].sol);
      queue[0].sol -= take;
      rest -= take;
      if (queue[0].sol <= 1e-9) queue.shift();
    }
  }
  let room = ent.totals.total_sol - ent.totals.lst_sol;
  for (const lot of queue.reverse()) {
    const sol = Math.min(lot.sol, room);
    room -= sol;
    const day = new Date(lot.t * 1000).toISOString().slice(0, 10);
    if (sol > 0 && price[day] !== undefined) days[day] = (days[day] ?? 0) + sol;
  }
}
const keys = Object.keys(days).sort();
same("days", out.etf.lots.length, keys.length, 0);
for (const [i, d] of keys.entries()) {
  const l = out.etf.lots[i];
  if (l?.date !== d) problems.push(`lot ${i}: file ${l?.date}, recomputed ${d}`);
  else {
    same(`${d} SOL`, l.sol, r4(days[d]));
    same(`${d} price`, l.price, r4(price[d]));
  }
}
const dated = out.etf.lots.reduce((s, l) => s + l.sol, 0);
const cost = out.etf.lots.reduce((s, l) => s + l.sol * l.price, 0);
same("all ETF SOL", out.etf.all_sol, r4(all));
same("dated SOL", out.etf.dated_sol, r4(dated));
same("average entry", out.etf.avg_entry, r4(cost / dated));
const byPrice = [...out.etf.lots].sort((a, b) => a.price - b.price);
let acc = 0;
same("median entry", out.etf.median_entry, byPrice.find((l) => (acc += l.sol) >= dated / 2).price);
same("dated plus excluded", r4(dated) + out.etf.excluded.reduce((s, e) => s + e.sol, 0), r4(all));
same("funds' dated SOL", out.etf.funds.reduce((s, x) => s + x.dated, 0), dated, 1e-5);

// 2. Companies with a Coingecko average cost and at least 40K SOL.
const companies = read("data/coingecko/mnav.json")
  .companies.map((c) => [c, c.holdings.find((h) => h.coin === "solana")])
  .filter(([, h]) => h && h.amount >= 40_000 && h.avg_cost_usd);
same("companies", out.companies.length, companies.length, 0);
for (const [c, h] of companies) {
  const o = out.companies.find((x) => x.id === c.id);
  if (!o) problems.push(`${c.id} is missing`);
  else same(`${c.id} average cost`, o.avg_cost, r4(h.avg_cost_usd));
}
const coSol = out.companies.reduce((s, c) => s + c.sol, 0);
same("combined average entry", out.combined.avg_entry, r4((cost + out.companies.reduce((s, c) => s + c.sol * c.avg_cost, 0)) / (dated + coSol)));

// 3. The live figures, for a price.
const live = Number(process.argv[2] ?? daily.at(-1)[1]);
const usd = (n) => `${n < 0 ? "-" : ""}$${Math.abs(n).toLocaleString("en-US", { maximumFractionDigits: 0 })}`;
const under = out.etf.lots.filter((l) => l.price > live).reduce((s, l) => s + l.sol, 0);
console.log(`at SOL $${live.toFixed(2)}:`);
console.log(`  ETFs: ${Math.round(dated).toLocaleString("en-US")} SOL dated of ${Math.round(all).toLocaleString("en-US")}, average entry $${out.etf.avg_entry.toFixed(2)}, median $${out.etf.median_entry.toFixed(2)}`);
console.log(`  change ${((live / out.etf.avg_entry - 1) * 100).toFixed(1)}%, paper result ${usd(dated * (live - out.etf.avg_entry))}, under water ${((under / dated) * 100).toFixed(1)}% of dated SOL`);
console.log(`  with ${out.companies.length} companies: average entry $${out.combined.avg_entry.toFixed(2)}, paper result ${usd(out.combined.sol * (live - out.combined.avg_entry))}`);
if (problems.length) {
  console.error(`${problems.length} figures differ:\n  ${problems.slice(0, 20).join("\n  ")}`);
  process.exit(1);
}
console.log("every figure in data/derived/underwater.json matches its sources");
