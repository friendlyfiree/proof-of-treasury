// The US spot SOL ETFs as the market sees them, from data/market/etf-market.json (pipeline/fetch-market.ts): closing share
// prices from Alpha Vantage; net flows, net assets, value traded and premium to NAV from SoSoValue. A day's flow is turned
// into SOL at Coingecko's SOL price of the 4 pm New York close, from the hourly prices the site already keeps.
import { read, rows } from "@/lib/data";
import type { ShareQuote } from "@/lib/quote";

export type Quote = { day: string; price: number; previous_close: number; change: number; change_pct: number; volume: number };
type Fund = {
  issuer: string | null;
  as_of: string | null;
  daily_net_inflow: number | null;
  cum_net_inflow: number | null;
  net_assets: number | null;
  value_traded: number | null;
  premium: number | null;
  fee: number | null;
};
type MarketFile = {
  fetched_at: string;
  sosovalue: {
    read_at: string;
    as_of: string | null;
    total: { net_assets: number | null; daily_net_inflow: number | null; cum_net_inflow: number | null; value_traded: number | null; sol_held: number | null; share_of_sol_market_cap: number | null };
    funds: Record<string, Fund>;
  } | null;
  quotes: { read_at: string; funds: Record<string, Quote> } | null;
  /** the other SOL funds' listings, by our ticker */
  listings?: { read_at: string; funds: Record<string, Quote & { symbol: string; venue: string | null; currency: string }> } | null;
};


/** The share quote of one of our funds by its ticker; null when no listing of it is quoted (VIRSOL). */
export function shareQuote(ticker: string | null): ShareQuote | null {
  if (!ticker) return null;
  const m = read<MarketFile>("market/etf-market.json");
  const us = m?.quotes?.funds[ticker];
  if (us) return { day: us.day, price: us.price, change_pct: us.change_pct, currency: "USD", venue: null };
  const l = m?.listings?.funds[ticker];
  return l ? { day: l.day, price: l.price, change_pct: l.change_pct, currency: l.currency, venue: l.venue } : null;
}

export type MarketRow = { ticker: string; id: string | null; name: string; issuer: string | null; quote: Quote | null; fund: Fund | null; flow_sol: number | null };
export type Market = {
  as_of: string | null;
  quotes_day: string | null;
  total: NonNullable<MarketFile["sosovalue"]>["total"] | null;
  total_flow_sol: number | null;
  /** Coingecko's SOL price at the close of the flow day */
  close: { usd: number; at: string } | null;
  rows: MarketRow[];
};

/** Coingecko's SOL price at 4 pm in New York on a day (21:00 UTC in winter, 20:00 in summer), from the hourly prices. */
export function solAtClose(day: string): { usd: number; at: string } | null {
  const hourly = read<{ prices: Record<string, [number, number][]> }>("coingecko/hourly.json")?.prices?.solana ?? [];
  const zone = new Intl.DateTimeFormat("en-US", { timeZone: "America/New_York", timeZoneName: "short" }).formatToParts(new Date(`${day}T17:00:00Z`)).find((p) => p.type === "timeZoneName")?.value;
  const t = Date.parse(`${day}T${zone === "EDT" ? "20" : "21"}:00:00Z`) / 1000;
  let best: [number, number] | null = null;
  for (const p of hourly) if (Math.abs(p[0] - t) <= 1800 && (!best || Math.abs(p[0] - t) < Math.abs(best[0] - t))) best = p;
  return best ? { usd: best[1], at: new Date(best[0] * 1000).toISOString() } : null;
}

let cache: Market | null | undefined;

/** Every US spot SOL ETF SoSoValue lists, largest first, matched to the holder pages by ticker. */
export function market(): Market | null {
  if (cache !== undefined) return cache;
  const m = read<MarketFile>("market/etf-market.json");
  if (!m || (!m.sosovalue && !m.quotes)) return (cache = null);
  const s = m.sosovalue;
  const close = s?.as_of ? solAtClose(s.as_of) : null;
  const ours = new Map(rows().filter((r) => r.kind === "etf" && r.ticker).map((r) => [r.ticker!.toUpperCase(), r]));
  const tickers = [...new Set([...Object.keys(s?.funds ?? {}), ...Object.keys(m.quotes?.funds ?? {})])];
  const list: MarketRow[] = tickers.map((t) => {
    const fund = s?.funds[t] ?? null;
    const r = ours.get(t);
    // a day's flow in SOL only when the flow is of the day the price is from
    const flowSol = fund?.daily_net_inflow !== null && fund?.daily_net_inflow !== undefined && close && fund.as_of === s?.as_of ? fund.daily_net_inflow / close.usd : null;
    return { ticker: t, id: r?.id ?? null, name: r?.name ?? `${fund?.issuer ?? ""} ${t}`.trim(), issuer: fund?.issuer ?? null, quote: m.quotes?.funds[t] ?? null, fund, flow_sol: flowSol };
  });
  list.sort((a, b) => (b.fund?.net_assets ?? 0) - (a.fund?.net_assets ?? 0) || a.ticker.localeCompare(b.ticker));
  const tf = s?.total.daily_net_inflow;
  const quotesDays = [...new Set(list.map((x) => x.quote?.day).filter(Boolean))].sort();
  return (cache = {
    as_of: s?.as_of ?? null,
    quotes_day: quotesDays.at(-1) ?? null,
    total: s?.total ?? null,
    total_flow_sol: tf !== null && tf !== undefined && close ? tf / close.usd : null,
    close,
    rows: list,
  });
}

/** One fund's market figures, by the holder page's id. */
export const marketOf = (id: string) => market()?.rows.find((x) => x.id === id) ?? null;
