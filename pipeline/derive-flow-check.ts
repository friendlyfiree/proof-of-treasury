// Reported US ETF flows against the funds' own transfers: see pipeline/lib/flow-check.ts. A result is fixed once its
// window has closed, so a later refresh never rewrites it, and the transfers it used stay on record here.
// Reproduce with: node pipeline/derive-flow-check.ts
import { readdirSync } from "node:fs";
import { readJson, writeJson } from "./lib/io.ts";
import { BUSINESS_DAYS, MIN_FLOW_USD, TOLERANCE, type Check, type Transfer, checkFlows } from "./lib/flow-check.ts";

const OUT = "data/derived/flow-check.json";
const DIR = "data/registry/entities";

type Reg = { entity_id: string; kind: string; ticker: string | null; wallets: { added?: string }[] };
const regs = readdirSync(DIR).filter((f) => f.endsWith(".json")).map((f) => readJson<Reg>(`${DIR}/${f}`)!);
const days = readJson<{ days: Record<string, Record<string, { flow: number | null }>> }>("data/market/history/etf-market.json")?.days ?? {};
const transfers = (readJson<{ events: (Transfer & { chain: string; coin: string })[] }>("data/onchain/transfers.json")?.events ?? []).filter(
  (e) => e.chain === "solana" && e.coin === "solana",
);
const hourly = readJson<{ prices: Record<string, [number, number][]> }>("data/coingecko/hourly.json")?.prices?.solana ?? [];
const previous = readJson<{ checks: Check[] }>(OUT)?.checks ?? [];

// US tickers only: the European BSOL shares its ticker with the US fund.
const idOf: Record<string, string> = {};
const addressesSince: Record<string, string> = {};
for (const r of regs) {
  if (r.kind !== "etf" || !r.ticker || r.entity_id.endsWith("-eu")) continue;
  idOf[r.ticker.toUpperCase()] = r.entity_id;
  const added = r.wallets.map((w) => w.added).filter((d): d is string => !!d).sort();
  if (added.length) addressesSince[r.entity_id] = added.at(-1)!;
}

/** Coingecko's SOL price at 4 pm in New York (21:00 UTC in winter, 20:00 in summer), within half an hour. */
function closeAt(day: string): number {
  const zone = new Intl.DateTimeFormat("en-US", { timeZone: "America/New_York", timeZoneName: "short" }).formatToParts(new Date(`${day}T17:00:00Z`)).find((p) => p.type === "timeZoneName")?.value;
  return Date.parse(`${day}T${zone === "EDT" ? "20" : "21"}:00:00Z`);
}

function closeOn(day: string): number | null {
  const t = closeAt(day) / 1000;
  let best: [number, number] | null = null;
  for (const p of hourly) if (Math.abs(p[0] - t) <= 1800 && (!best || Math.abs(p[0] - t) < Math.abs(best[0] - t))) best = p;
  return best ? best[1] : null;
}

const checks = checkFlows({ days, idOf, addressesSince, closeOn, closeAt, transfers, now: Date.now(), previous });
const count = (s: Check["status"]) => checks.filter((c) => c.status === s).length;
writeJson(OUT, {
  note: `Each US fund's daily flow of at least ${MIN_FLOW_USD} USD as SoSoValue publishes it, turned into SOL at Coingecko's price of the 4 pm New York close, against the fund's own transfers from that close to the end of business day ${BUSINESS_DAYS} after it. Up to three transfers in the flow's direction, or batches of transfers sent within ten minutes of each other, may add up to it; within ${TOLERANCE * 100}% is a match. A result is fixed two days after its window closes, so a transfer that reached our data late still counts. Reproduce with: node pipeline/derive-flow-check.ts`,
  updated_at: new Date().toISOString(),
  summary: { checked: count("matched") + count("no_match"), matched: count("matched"), no_match: count("no_match"), waiting: count("waiting"), not_traced: count("not_traced") },
  checks,
});
console.log(`Flow check: ${count("matched")} matched, ${count("no_match")} no match, ${count("waiting")} waiting, ${count("not_traced")} not traced.`);
