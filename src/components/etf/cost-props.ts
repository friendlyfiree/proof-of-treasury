import type { EntryCostProps } from "@/components/etf/entry-cost";
import { LISTED_IN } from "@/lib/brands";
import { read, rows, solPrice, underwater } from "@/lib/data";
import * as f from "@/lib/format";
import { flagLogo, logoOf, rowLogo } from "@/lib/logos";

/** The COST panel's figures: arrival lots from data/derived/underwater.json and the stored SOL price, which the page re-prices live. */
export function entryCostProps(): EntryCostProps | null {
  const uw = underwater();
  const price = solPrice();
  if (!uw || !price) return null;
  const all = rows();
  // Coingecko's daily SOL price from just before the first arrival, one value a day at two decimals: the line the dots sit on
  const first = uw.etf.lots[0]?.date;
  const from = first ? new Date(Date.parse(first) - 20 * 86_400_000).toISOString().slice(0, 10) : null;
  const daily = from ? (read<{ prices: [string, number][] }>("coingecko/sol-price-daily.json")?.prices ?? []).filter(([d]) => d >= from) : [];
  return {
    lots: uw.etf.lots.map((l) => [l.date, l.price, l.sol, l.funds.join(" ")]),
    avg: uw.etf.avg_entry,
    median: uw.etf.median_entry,
    dated: uw.etf.dated_sol,
    all: uw.etf.all_sol,
    excluded: uw.etf.excluded,
    // each fund with its page, issuer, logo and the flag of where it is listed
    funds: uw.etf.funds.map(({ id, ticker, dated, avg_entry }) => {
      const r = all.find((x) => x.registry_id === id);
      const code = LISTED_IN[id];
      const flag = code ? flagLogo(code) : null;
      // a registry entry for several ETPs has a name, not a ticker: it shows as the name
      const named = /\s/.test(ticker);
      return {
        ticker: named ? "" : ticker,
        dated,
        avg_entry,
        href: r ? `/entity/${r.id}` : null,
        issuer: named ? ticker : r ? f.shortName(r.name, "etf") : null,
        logo: r ? rowLogo(r) : logoOf({ id, name: ticker, kind: "etf" }),
        flag: code && flag ? { code, file: flag } : null,
      };
    }),
    companies: uw.companies.map(({ id, name, sol, avg_cost }) => {
      const r = all.find((x) => x.id === id);
      return { id, name, sol, avg_cost, ticker: r?.ticker ?? null, href: r ? `/entity/${r.id}` : null, logo: r ? rowLogo(r) : logoOf({ id, name, kind: "treasury_company" }) };
    }),
    combined: uw.combined,
    price: price.usd,
    path: daily.length ? { from: daily[0][0], usd: daily.map(([, v]) => Math.round(v * 100) / 100) } : null,
  };
}
