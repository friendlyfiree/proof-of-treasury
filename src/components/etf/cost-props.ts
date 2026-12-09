import type { EntryCostProps } from "@/components/etf/entry-cost";
import { solPrice, underwater } from "@/lib/data";

/** The COST panel's figures: arrival lots from data/derived/underwater.json and the stored SOL price, which the page re-prices live. */
export function entryCostProps(): EntryCostProps | null {
  const uw = underwater();
  const price = solPrice();
  if (!uw || !price) return null;
  return {
    lots: uw.etf.lots.map((l) => [l.date, l.price, l.sol, l.funds.join(" ")]),
    avg: uw.etf.avg_entry,
    median: uw.etf.median_entry,
    dated: uw.etf.dated_sol,
    all: uw.etf.all_sol,
    excluded: uw.etf.excluded,
    funds: uw.etf.funds.map(({ ticker, dated, avg_entry }) => ({ ticker, dated, avg_entry })),
    companies: uw.companies.map(({ id, name, sol, avg_cost }) => ({ id, name, sol, avg_cost })),
    combined: uw.combined,
    price: price.usd,
  };
}
