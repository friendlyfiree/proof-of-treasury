// The US spot SOL ETFs as the market sees them, once a day: each fund's net flow, net assets and premium or discount to
// its NAV from SoSoValue, and its closing share price from Alpha Vantage (end of day; the free plan allows 25 calls a
// day, so each symbol is read once a day). Writes data/market/etf-market.json and adds the day to
// data/market/history/etf-market.json. A source that fails, or has no key, keeps its last answer with its own date.
import { alphaVantageKey, sosovalueKey } from "./lib/env.ts";
import { fetchRetry } from "./lib/http.ts";
import { readJson, writeJson } from "./lib/io.ts";
import { stepNote } from "./lib/step-notes.ts";

const OUT = "data/market/etf-market.json";
const HISTORY = "data/market/history/etf-market.json";
const SOSO = "https://openapi.sosovalue.com/openapi/v2/etf/currentEtfDataMetrics";
const SOSO_TYPE = "us-sol-spot";
const AV = "https://www.alphavantage.co/query";
/** Quotes once a day: the refresh runs twice a day and the free plan allows 25 calls. */
const QUOTES_EVERY_MS = 20 * 3_600_000;
/** The free plan allows about 5 calls a minute. */
const GAP_MS = 13_000;
/** The funds to quote when SoSoValue has not answered yet. */
const FALLBACK = ["BSOL", "FSOL", "GSOL", "MSOL", "VSOL", "SOEZ", "TSOL", "QSOL", "SOLC"];
// The other SOL funds the site tracks, by our ticker: the listing Alpha Vantage quotes. ASOL's home listing is SIX, which
// Alpha Vantage does not quote, so its Xetra line stands in. VIRSOL (Nasdaq Stockholm) has no Alpha Vantage symbol.
const LISTINGS: Record<string, { symbol: string; venue: string | null; currency: string }> = {
  SSK: { symbol: "SSK", venue: null, currency: "USD" },
  NCIQ: { symbol: "NCIQ", venue: null, currency: "USD" },
  ASOL: { symbol: "ASOL.DEX", venue: "Xetra", currency: "EUR" },
  SOLQ: { symbol: "SOLQ.TRT", venue: "TSX", currency: "CAD" },
  SOLL: { symbol: "SOLL.TRT", venue: "TSX", currency: "CAD" },
  "BSOL.DE": { symbol: "BSOL.DEX", venue: "Xetra", currency: "EUR" },
  ESOL: { symbol: "ESOL.DEX", venue: "Xetra", currency: "EUR" },
};

type Point = { value?: string | null; lastUpdateDate?: string | null; status?: string } | null | undefined;
type SosoFund = Record<string, Point> & { ticker?: string; institute?: string };
type SosoAnswer = { code?: number; msg?: string; data?: Record<string, Point> & { list?: SosoFund[] } };

export type MarketFund = {
  issuer: string | null;
  as_of: string | null;
  /** USD; null when SoSoValue published none for the day, which is not a flow of 0 */
  daily_net_inflow: number | null;
  cum_net_inflow: number | null;
  net_assets: number | null;
  value_traded: number | null;
  /** market price over NAV, minus one */
  premium: number | null;
  fee: number | null;
};
export type Quote = { day: string; price: number; previous_close: number; change: number; change_pct: number; volume: number };
export type MarketFile = {
  fetched_at: string;
  sosovalue: {
    read_at: string;
    source: string;
    as_of: string | null;
    total: { net_assets: number | null; daily_net_inflow: number | null; cum_net_inflow: number | null; value_traded: number | null; sol_held: number | null; share_of_sol_market_cap: number | null };
    funds: Record<string, MarketFund>;
  } | null;
  quotes: { read_at: string; source: string; funds: Record<string, Quote> } | null;
  /** share prices of the funds outside SoSoValue's US list, by our ticker */
  listings?: { read_at: string; source: string; funds: Record<string, Listing> } | null;
  /** when each Alpha Vantage symbol was last asked for */
  quote_reads?: Record<string, string>;
};
export type Listing = Quote & { symbol: string; venue: string | null; currency: string };
type History = { days: Record<string, Record<string, { flow: number | null; net_assets: number | null; premium: number | null; price: number | null }>> };

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
/** A published figure, or null when the value is missing or empty: an empty flow is not a flow of 0. */
const num = (p: Point): number | null => {
  const v = p?.value;
  if (v === null || v === undefined || String(v).trim() === "") return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
};
const day = (p: Point): string | null => (p?.lastUpdateDate && /^\d{4}-\d{2}-\d{2}$/.test(p.lastUpdateDate) ? p.lastUpdateDate : null);

async function readSoso(key: string): Promise<NonNullable<MarketFile["sosovalue"]>> {
  const res = await fetchRetry(SOSO, { method: "POST", headers: { "content-type": "application/json", "x-soso-api-key": key }, body: JSON.stringify({ type: SOSO_TYPE }) });
  if (!res.ok) throw new Error(`SoSoValue answered ${res.status}`);
  const j = (await res.json()) as SosoAnswer;
  const d = j.data;
  if (j.code !== 0 || !d?.list?.length) throw new Error(`SoSoValue answered code ${j.code ?? "?"} with ${d?.list?.length ?? 0} funds`);
  const funds: Record<string, MarketFund> = {};
  for (const f of d.list) {
    if (!f.ticker) continue;
    funds[f.ticker.toUpperCase()] = {
      issuer: f.institute ?? null,
      as_of: day(f.dailyNetInflow) ?? day(f.netAssets),
      daily_net_inflow: num(f.dailyNetInflow),
      cum_net_inflow: num(f.cumNetInflow),
      net_assets: num(f.netAssets),
      value_traded: num(f.dailyValueTraded),
      premium: num(f.discountPremiumRate),
      fee: num(f.fee),
    };
  }
  return {
    read_at: new Date().toISOString(),
    source: `POST ${SOSO} {"type":"${SOSO_TYPE}"}`,
    as_of: day(d.dailyNetInflow) ?? day(d.totalNetAssets),
    total: {
      net_assets: num(d.totalNetAssets),
      daily_net_inflow: num(d.dailyNetInflow),
      cum_net_inflow: num(d.cumNetInflow),
      value_traded: num(d.dailyTotalValueTraded),
      sol_held: num(d.totalTokenHoldings),
      share_of_sol_market_cap: num(d.totalNetAssetsPercentage),
    },
    funds,
  };
}

/** One GLOBAL_QUOTE; null when the answer has no quote (unknown symbol, or the day's calls are used up). */
async function quote(key: string, symbol: string): Promise<Quote | null> {
  const url = new URL(AV);
  url.searchParams.set("function", "GLOBAL_QUOTE");
  url.searchParams.set("symbol", symbol);
  url.searchParams.set("apikey", key);
  const res = await fetchRetry(url.toString(), {}, { tries: 2 });
  if (!res.ok) throw new Error(`Alpha Vantage answered ${res.status}`);
  const j = (await res.json()) as Record<string, Record<string, string> | string>;
  // a limit or key message comes back as Note or Information, with a 200
  if (typeof j.Note === "string" || typeof j.Information === "string") throw new Error("Alpha Vantage limit or key message");
  const q = j["Global Quote"];
  if (!q || typeof q !== "object" || !q["05. price"]) return null;
  const n = (k: string) => Number(String(q[k] ?? "").replace("%", ""));
  const out = { day: q["07. latest trading day"], price: n("05. price"), previous_close: n("08. previous close"), change: n("09. change"), change_pct: n("10. change percent") / 100, volume: n("06. volume") };
  return /^\d{4}-\d{2}-\d{2}$/.test(out.day) && [out.price, out.previous_close, out.change, out.change_pct, out.volume].every(Number.isFinite) && out.price > 0 ? out : null;
}

async function main(): Promise<void> {
  const prev = readJson<MarketFile>(OUT);
  const next: MarketFile = { fetched_at: new Date().toISOString(), sosovalue: prev?.sosovalue ?? null, quotes: prev?.quotes ?? null, listings: prev?.listings ?? null };
  const failed: string[] = [];

  const sk = sosovalueKey();
  if (!sk) console.log("No SOSOVALUE_API_KEY: keeping the last SoSoValue answer.");
  else {
    try {
      next.sosovalue = await readSoso(sk);
      console.log(`SoSoValue: ${Object.keys(next.sosovalue.funds).length} funds, as of ${next.sosovalue.as_of}`);
    } catch (err) {
      failed.push((err as Error).message);
    }
  }

  const ak = alphaVantageKey();
  if (!ak) console.log("No ALPHAVANTAGE_API_KEY: keeping the last quotes.");
  else {
    const symbols = Object.keys(next.sosovalue?.funds ?? {}).length ? Object.keys(next.sosovalue!.funds) : FALLBACK;
    const funds: Record<string, Quote> = { ...(prev?.quotes?.funds ?? {}) };
    const other: Record<string, Listing> = { ...(prev?.listings?.funds ?? {}) };
    // when each symbol was last asked for; a file from before this field has one time for the US list
    const reads: Record<string, string> = { ...(prev?.quote_reads ?? {}) };
    if (!prev?.quote_reads && prev?.quotes?.read_at) for (const s of symbols) reads[s] = prev.quotes.read_at;
    const lastRead = (sym: string) => Date.parse(reads[sym] ?? "") || 0;
    // each symbol once in QUOTES_EVERY_MS, the ones never read or read longest ago first, so a new listing does not
    // wait behind the day's limit
    type Job = { key: string; symbol: string; listing: (typeof LISTINGS)[string] | null };
    const jobs: Job[] = [...symbols.map((s) => ({ key: s, symbol: s, listing: null })), ...Object.entries(LISTINGS).map(([key, l]) => ({ key, symbol: l.symbol, listing: l }))]
      .filter((j) => Date.now() - lastRead(j.symbol) >= QUOTES_EVERY_MS)
      .sort((a, b) => lastRead(a.symbol) - lastRead(b.symbol));
    let got = 0;
    let gotOther = 0;
    for (const [i, j] of jobs.entries()) {
      if (i) await sleep(GAP_MS);
      try {
        const q = await quote(ak, j.symbol);
        reads[j.symbol] = new Date().toISOString();
        if (!q) console.log(`No quote for ${j.symbol}: the last one is kept.`);
        else if (j.listing) (other[j.key] = { ...q, ...j.listing }), gotOther++;
        else (funds[j.key] = q), got++;
      } catch (err) {
        // a limit message ends the round; every fund keeps its last quote, and the symbols not reached come first next time
        failed.push(`${j.symbol}: ${(err as Error).message}`);
        break;
      }
    }
    if (got) next.quotes = { read_at: new Date().toISOString(), source: `${AV}?function=GLOBAL_QUOTE&symbol={ticker}`, funds };
    if (gotOther) next.listings = { read_at: new Date().toISOString(), source: `${AV}?function=GLOBAL_QUOTE&symbol={symbol}`, funds: other };
    next.quote_reads = reads;
    console.log(jobs.length ? `Alpha Vantage: ${got} US quotes and ${gotOther} other listings, of ${jobs.length} due` : "Every quote was read in the last 20 h: kept.");
  }

  writeJson(OUT, next);

  // one entry per US trading day, from the SoSoValue answer and the quotes of the same day
  const s = next.sosovalue;
  if (s?.as_of) {
    const h = readJson<History>(HISTORY) ?? { days: {} };
    h.days[s.as_of] = Object.fromEntries(
      Object.entries(s.funds).map(([t, f]) => {
        const q = next.quotes?.funds[t];
        return [t, { flow: f.daily_net_inflow, net_assets: f.net_assets, premium: f.premium, price: q && q.day === s.as_of ? q.price : null }];
      }),
    );
    h.days = Object.fromEntries(Object.entries(h.days).sort(([a], [b]) => a.localeCompare(b)));
    writeJson(HISTORY, h);
  }

  // a source that failed keeps its last answer and is noted in data/status.json; the step only goes red when neither
  // source has ever answered, since a red step would throw away the quotes read this run
  if (failed.length) {
    console.log(`Kept the last answer for: ${failed.join("; ")}`);
    stepNote("kept_last", failed);
  }
  if (!next.sosovalue && !next.quotes) process.exitCode = 1;
}

await main();
