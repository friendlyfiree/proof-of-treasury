import { read, rows, underwater } from "@/lib/data";
import { rowLogo } from "@/lib/logos";

/** [arrival day, Coingecko's SOL price that day, SOL still held] */
export type FundLot = [string, number, number];
export type FundLots = { id: string; ticker: string; avg: number; dated: number; lots: FundLot[] };

const r4 = (n: number) => Math.round(n * 1e4) / 1e4;

/** What is left of the inflows after the outflows, oldest out first: [unix seconds, SOL]. */
function fifo(flows: [number, number, ...unknown[]][]): [number, number][] {
  const left: [number, number][] = [];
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
    }
  }
  return left;
}

let cache: FundLots[] | null = null;
/**
 * Each SOL ETF's own arrival lots, worked out from the same files and in the same way as data/derived/underwater.json
 * (pipeline/derive-underwater.ts): inflows matched against outflows first in, first out, the newest kept up to what the
 * fund holds now, each priced at Coingecko's SOL price on the day it arrived. A fund's average here is its average in
 * the By fund table.
 */
export function fundLots(): FundLots[] {
  if (cache) return cache;
  const flows = read<{ funds: Record<string, { flows: [number, number, string][] }> }>("onchain/arrivals.json")?.funds ?? {};
  const priceOn = new Map(read<{ prices: [string, number][] }>("coingecko/sol-price-daily.json")?.prices ?? []);
  cache = (underwater()?.etf.funds ?? []).flatMap((f) => {
    const t = read<{ totals: { total_sol: number; lst_sol: number } }>(`onchain/entities/${f.id}.json`)?.totals;
    if (!t) return [];
    let room = t.total_sol - t.lst_sol;
    const byDay = new Map<string, number>();
    for (const [ts, sol] of fifo(flows[f.id]?.flows ?? []).reverse()) {
      const take = Math.min(sol, room);
      room -= take;
      if (take <= 0) continue;
      const day = new Date(ts * 1000).toISOString().slice(0, 10);
      if (priceOn.has(day)) byDay.set(day, (byDay.get(day) ?? 0) + take);
    }
    const lots = [...byDay].sort(([a], [b]) => a.localeCompare(b)).map(([d, sol]): FundLot => [d, r4(priceOn.get(d)!), r4(sol)]);
    return lots.length ? [{ id: f.id, ticker: f.ticker, avg: f.avg_entry, dated: f.dated, lots }] : [];
  });
  return cache;
}

/** The funds the page offers as chips before their lots are loaded: id, label and logo, largest first. */
export function fundChips(): { id: string; label: string; logo: string | null }[] {
  const all = rows();
  return (underwater()?.etf.funds ?? []).map((f) => {
    const r = all.find((x) => x.registry_id === f.id);
    // a registry entry for several ETPs, like "Virtune (all ETPs)", has a name: its issuer stands for it
    return { id: f.id, label: f.ticker.includes("(") ? f.ticker.split(" ")[0] : f.ticker, logo: r ? rowLogo(r) : null };
  });
}
