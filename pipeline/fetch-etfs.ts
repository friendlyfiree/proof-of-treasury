// Fetches the SOL each ETF or ETP reports holding, straight from the issuer,
// into data/etf/holdings.json and a per-fund history in data/etf/history/.
// A fund whose fetch fails keeps its last stored value, marked with the error.
import { ETF_SOURCES, type EtfSource } from "./lib/etf-sources.ts";
import { fetchRetry } from "./lib/http.ts";
import { readJson, writeJson } from "./lib/io.ts";

const OUT = "data/etf";
const UA = "Mozilla/5.0 (compatible; proof-of-treasury; +https://github.com/friendlyfiree/proof-of-treasury)";

type Holding = {
  as_of: string;
  sol_held: number;
  sol_per_share: number | null;
  shares_outstanding: number | null;
  source_url: string;
};
type ManualFile = { entries: Record<string, Holding & { recorded_on: string }> };
type FundRow = Omit<EtfSource, "data_url"> &
  Partial<Holding> & { status: "ok" | "stale" | "no_data"; fetched_at: string | null; error?: string };
type HistoryFile = { ticker: string; points: { as_of: string; sol_held: number; source_url: string }[] };

const num = (s: string | number | null | undefined): number | null => {
  if (s === null || s === undefined) return null;
  const n = typeof s === "number" ? s : Number(String(s).replace(/[,\s]/g, ""));
  return Number.isFinite(n) ? n : null;
};

/** MM/DD/YYYY to YYYY-MM-DD */
const usDate = (s: string): string => {
  const m = s.match(/(\d{2})\/(\d{2})\/(\d{4})/);
  if (!m) throw new Error(`unexpected date "${s}"`);
  return `${m[3]}-${m[1]}-${m[2]}`;
};

async function get(url: string): Promise<Response> {
  const res = await fetchRetry(url, { headers: { "user-agent": UA, accept: "application/json,text/html" } });
  if (!res.ok) throw new Error(`HTTP ${res.status} from ${new URL(url).host}`);
  return res;
}

async function from21Shares(src: EtfSource): Promise<Holding> {
  type Body = {
    data: {
      valuation_date: string;
      total_units_outstanding: number;
      constituents: { ticker: string; quantity: number; coin_entitlement_per_share: number }[];
    };
  };
  const { data } = (await (await get(src.data_url!)).json()) as Body;
  const sol = data.constituents.find((c) => c.ticker === "SOL");
  if (!sol) throw new Error("no SOL constituent");
  const computed = sol.coin_entitlement_per_share * data.total_units_outstanding;
  // "quantity" is the fund total for some products and a per-unit amount for others.
  const reportedTotal = Math.abs(sol.quantity - computed) / computed < 0.05;
  return {
    as_of: data.valuation_date,
    sol_held: reportedTotal ? sol.quantity : computed,
    sol_per_share: sol.coin_entitlement_per_share,
    shares_outstanding: data.total_units_outstanding,
    source_url: src.page_url,
  };
}

async function fromBitwise(src: EtfSource): Promise<Holding> {
  const html = await (await get(src.page_url)).text();
  const text = html.replace(/<!--.*?-->/g, "").replace(/<[^>]+>/g, " ").replace(/\s+/g, " ");
  const held = num(text.match(/Solana \(SOL\) in Trust\s*([\d,.]+)/)?.[1]);
  const asOf = text.match(/Data as of:?\s*(\d{2}\/\d{2}\/\d{4})/)?.[1];
  const shares = num(text.match(/Shares Outstanding\s*([\d,]+)/)?.[1]);
  if (!held || !asOf) throw new Error("holdings not found on page (layout changed?)");
  return {
    as_of: usDate(asOf),
    sol_held: held,
    sol_per_share: shares ? held / shares : null,
    shares_outstanding: shares,
    source_url: src.page_url,
  };
}

const manual = readJson<ManualFile>(`${OUT}/manual.json`)?.entries ?? {};
// Read by fetch-etps.ts from the issuer's page (run it first); key "<registry_id>:solana".
const issuer = readJson<{ entries: Record<string, { amount: number; as_of: string; source_url: string; stale?: boolean }> }>(`${OUT}/crosschain-issuer.json`)?.entries ?? {};

async function fetchOne(src: EtfSource): Promise<Holding | null> {
  switch (src.method) {
    case "21shares_api":
      return from21Shares(src);
    case "bitwise_page":
      return fromBitwise(src);
    case "issuer_page": {
      const e = issuer[`${src.registry_id}:solana`];
      if (e?.stale) throw new Error("issuer page could not be read today");
      return e ? { as_of: e.as_of, sol_held: e.amount, sol_per_share: null, shares_outstanding: null, source_url: e.source_url } : null;
    }
    case "manual": {
      const m = manual[src.ticker];
      return m ? { as_of: m.as_of, sol_held: m.sol_held, sol_per_share: m.sol_per_share, shares_outstanding: m.shares_outstanding, source_url: m.source_url } : null;
    }
  }
}

// 3iQ's unit count was once filed under the date of the page's returns table: no figure belongs to that day
const MISDATED: Record<string, string> = { SOLQ: "2026-11-30" };

function addToHistory(ticker: string, h: Holding): void {
  const file = `${OUT}/history/${ticker}.json`;
  const hist = readJson<HistoryFile>(file) ?? { ticker, points: [] };
  const points = hist.points.filter((p) => p.as_of !== h.as_of && p.as_of !== MISDATED[ticker]);
  points.push({ as_of: h.as_of, sol_held: h.sol_held, source_url: h.source_url });
  points.sort((a, b) => a.as_of.localeCompare(b.as_of));
  writeJson(file, { ticker, points });
}

async function main(): Promise<void> {
  const previous = new Map((readJson<{ funds: FundRow[] }>(`${OUT}/holdings.json`)?.funds ?? []).map((f) => [f.ticker, f]));
  const funds: FundRow[] = [];

  for (const src of ETF_SOURCES) {
    const { data_url: _unused, ...meta } = src;
    try {
      const h = await fetchOne(src);
      if (!h) {
        funds.push({ ...meta, status: "no_data", fetched_at: null });
        continue;
      }
      addToHistory(src.ticker, h);
      funds.push({ ...meta, ...h, status: "ok", fetched_at: new Date().toISOString() });
    } catch (err) {
      const prev = previous.get(src.ticker);
      const error = err instanceof Error ? err.message : String(err);
      funds.push(prev?.sol_held ? { ...prev, status: "stale", error } : { ...meta, status: "no_data", fetched_at: null, error });
    }
  }

  const ok = funds.filter((f) => f.sol_held);
  writeJson(`${OUT}/holdings.json`, {
    note: "SOL held as reported by each issuer. Not yet compared with on-chain balances.",
    updated_at: new Date().toISOString(),
    total_sol_held: ok.reduce((s, f) => s + (f.sol_held ?? 0), 0),
    funds,
  });

  for (const f of funds) {
    const v = f.sol_held ? `${Math.round(f.sol_held).toLocaleString("en-US")} SOL as of ${f.as_of}` : "-";
    console.log(`${f.ticker.padEnd(5)} ${f.status.padEnd(7)} ${f.method.padEnd(20)} ${v}${f.error ? `  (${f.error})` : ""}`);
  }
}

await main();
