// Period check: between two consecutive disclosures, did the on-chain total move
// by the same amount as the disclosed holdings? Each disclosure (holdings at the end
// of its as-of day) is matched with the first on-chain snapshot taken after that day.
import { existsSync, readdirSync } from "node:fs";
import { ETF_SOURCES } from "./lib/etf-sources.ts";
import { readJson, writeJson } from "./lib/io.ts";
import type { RegistryEntity } from "./lib/registry.ts";

const MAX_LAG_DAYS = 2;
type Point = { date: string; sol: number };

const addDays = (day: string, n: number) => new Date(Date.parse(day) + n * 86_400_000).toISOString().slice(0, 10);

function disclosures(e: RegistryEntity): { points: Point[]; source: string } {
  const etf = ETF_SOURCES.find((s) => s.registry_id === e.entity_id);
  if (etf) {
    const h = readJson<{ points: { as_of: string; sol_held: number }[] }>(`data/etf/history/${etf.ticker}.json`);
    return { points: (h?.points ?? []).map((p) => ({ date: p.as_of, sol: p.sol_held })), source: `data/etf/history/${etf.ticker}.json` };
  }
  if (e.coingecko_entity_id) {
    const file = `data/coingecko/entities/${e.coingecko_entity_id}.json`;
    const c = readJson<{ transactions: { day: string; holding_balance: number }[] }>(file);
    return { points: (c?.transactions ?? []).map((t) => ({ date: t.day, sol: t.holding_balance })), source: file };
  }
  return { points: [], source: "" };
}

function onchainAfter(points: Point[], day: string): Point | undefined {
  return points.find((p) => p.date > day && p.date <= addDays(day, MAX_LAG_DAYS));
}

const REG = "data/registry/entities";
const entities = existsSync(REG) ? readdirSync(REG).filter((f) => f.endsWith(".json")).map((f) => readJson<RegistryEntity>(`${REG}/${f}`)!) : [];
const out = [];
let periods = 0;

for (const e of entities) {
  const d = disclosures(e);
  const onchain = (readJson<{ points: { date: string; total_sol: number }[] }>(`data/onchain/history/${e.entity_id}.json`)?.points ?? []).map(
    (p) => ({ date: p.date, sol: p.total_sol }),
  );
  const rows = [];
  for (let i = 1; i < d.points.length; i++) {
    const [a, b] = [d.points[i - 1], d.points[i]];
    const [oa, ob] = [onchainAfter(onchain, a.date), onchainAfter(onchain, b.date)];
    if (!oa || !ob || oa.date === ob.date) continue;
    const disclosed = b.sol - a.sol;
    const chain = ob.sol - oa.sol;
    rows.push({
      from: a.date,
      to: b.date,
      disclosed_change: Math.round(disclosed * 100) / 100,
      onchain_change: Math.round(chain * 100) / 100,
      difference: Math.round((chain - disclosed) * 100) / 100,
      onchain_snapshots: [oa.date, ob.date],
    });
  }
  periods += rows.length;
  out.push({ entity_id: e.entity_id, disclosure_source: d.source, disclosures: d.points.length, onchain_snapshots: onchain.length, periods: rows });
}

writeJson("data/onchain/period-check.json", {
  note: "Change in disclosed holdings between two disclosures vs change in the on-chain total over the same period. Needs an on-chain snapshot within 2 days after each disclosure, so it fills in as daily snapshots accumulate.",
  max_lag_days: MAX_LAG_DAYS,
  entities: out,
});
console.log(`Period check: ${entities.length} entities, ${periods} comparable periods.`);
