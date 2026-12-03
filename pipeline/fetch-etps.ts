// Holdings that ETFs and ETPs checked on Bitcoin and EVM chains report, read from each issuer's own page or API
// (pipeline/lib/etp-sources.ts). Writes data/etf/crosschain-issuer.json; fetch-btc.ts and fetch-evm.ts compare
// it with what the attributed addresses hold. A source that fails keeps its last value, marked stale.
import { readJson, writeJson } from "./lib/io.ts";
import { ETP_SOURCES, type EtpSource } from "./lib/etp-sources.ts";

const OUT = "data/etf/crosschain-issuer.json";
const UA = "Mozilla/5.0 (compatible; proof-of-treasury; +https://github.com/friendlyfiree/proof-of-treasury)";
type Entry = { amount: number; as_of: string; source_url: string; method: string; note?: string; stale?: boolean; error?: string };

const num = (s: string | undefined) => (s ? Number(s.replace(/[$,]/g, "")) : NaN);
const text = (html: string) => html.replace(/<!--.*?-->/gs, "").replace(/<[^>]+>/g, " ").replace(/&nbsp;/g, " ").replace(/\s+/g, " ");
const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const longDate = (s: string) => {
  const m = s.match(/(\w+) (\d{1,2}), (\d{4})/);
  return m ? `${m[3]}-${String(MONTHS.indexOf(m[1]) + 1).padStart(2, "0")}-${m[2].padStart(2, "0")}` : "";
};
const usDate = (s: string) => `${s.slice(6, 10)}-${s.slice(0, 2)}-${s.slice(3, 5)}`;

const pages = new Map<string, Promise<string>>();
async function load(url: string): Promise<string> {
  for (let attempt = 0; ; attempt++) {
    try {
      const r = await fetch(url, { headers: { "user-agent": UA, accept: url.includes("/api/") ? "application/json" : "text/html" }, signal: AbortSignal.timeout(30_000) });
      if (!r.ok) throw new Error(`HTTP ${r.status} from ${new URL(url).host}`);
      return await r.text();
    } catch (err) {
      if (attempt >= 2) throw err;
      await new Promise((r) => setTimeout(r, 3000 * (attempt + 1)));
    }
  }
}
function page(url: string): Promise<string> {
  if (!pages.has(url)) pages.set(url, load(url));
  return pages.get(url)!;
}

async function read(src: EtpSource): Promise<Omit<Entry, "method">> {
  switch (src.method) {
    case "21shares_api": {
      const { data } = JSON.parse(await page(src.data_url)) as { data: { valuation_date: string; total_units_outstanding: number; constituents: { ticker: string; coin_entitlement_per_share: number }[] } };
      const c = data.constituents.find((x) => x.ticker === src.symbol);
      if (!c) throw new Error(`no ${src.symbol} constituent`);
      return { amount: c.coin_entitlement_per_share * data.total_units_outstanding, as_of: data.valuation_date, source_url: src.page_url, note: "coin per share times shares outstanding" };
    }
    case "hashdex": {
      // "As of December 2, 2026 Name Shares Price Weight BTC Bitcoin 4,123.90 59,622.85 71.28% ..."
      const t = text(await page(src.data_url));
      const table = t.match(/As of (\w+ \d{1,2}, \d{4}) Name Shares Price Weight (.{0,2000})/);
      const amount = num(table?.[2].match(new RegExp(String.raw`\b${src.symbol} \S+ ([\d,.]+) [\d,.]+ [\d.]+%`))?.[1]);
      if (!table || !amount) throw new Error(`holdings table not found (layout changed?)`);
      return { amount, as_of: longDate(table[1]), source_url: src.page_url };
    }
    case "ishares": {
      // "Series Value as of 02/Dec/2026 USD 1,227,201,105 ... Index Level as of 02/Dec/2026 USD 59,396.63"
      const t = text(await page(src.data_url));
      const series = t.match(/Series Value as of (\d{2})\/(\w{3})\/(\d{4}) USD ([\d,.]+)/);
      const index = t.match(/Index Level as of \d{2}\/\w{3}\/\d{4} USD ([\d,.]+)/);
      const value = num(series?.[4]);
      const level = num(index?.[1]);
      if (!series || !value || !level) throw new Error("series value or index level not found (layout changed?)");
      const month = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"].indexOf(series[2]) + 1;
      return { amount: value / level, as_of: `${series[3]}-${String(month).padStart(2, "0")}-${series[1]}`, source_url: src.page_url, note: "series value divided by the index level (CME CF Bitcoin Reference Rate), both from the issuer's page" };
    }
    case "bitwise_index": {
      // "Holdings Data as of: 12/02/2026 ... Bitcoin Bitcoin BTC $59,667.66 -1.36% $1.20T $389,484,135.18 77.07% ..."
      const t = text(await page(src.data_url));
      const asOf = t.match(/Holdings Data as of:? (\d{2}\/\d{2}\/\d{4})/)?.[1];
      const row = t.match(new RegExp(String.raw`\b${src.symbol} \$([\d,.]+) [-+]?[\d.]+% \$[\d.]+[KMBT]? \$([\d,.]+) [\d.]+%`));
      const price = num(row?.[1]);
      const value = num(row?.[2]);
      if (!asOf || !price || !value) throw new Error("holdings table not found (layout changed?)");
      return { amount: value / price, as_of: usDate(asOf), source_url: src.page_url, note: "market value divided by price, both from the issuer's holdings table" };
    }
  }
}

const prev = readJson<{ entries: Record<string, Entry> }>(OUT)?.entries ?? {};
const entries: Record<string, Entry> = {};
for (const src of ETP_SOURCES) {
  try {
    const e = await read(src);
    if (!(e.amount > 0) || !/^\d{4}-\d{2}-\d{2}$/.test(e.as_of)) throw new Error(`bad reading ${JSON.stringify(e)}`);
    entries[src.key] = { ...e, method: src.method };
  } catch (err) {
    const msg = (err as Error).message;
    if (prev[src.key]) entries[src.key] = { ...prev[src.key], stale: true, error: msg };
    console.log(`- ${src.key}: ${msg}${prev[src.key] ? " (kept last value)" : ""}`);
  }
}

writeJson(OUT, {
  note: "Holdings reported by each issuer, read from its own page or API (pipeline/lib/etp-sources.ts). Key: <entity_id>:<coingecko coin id>.",
  fetched_at: new Date().toISOString(),
  entries,
});
console.log(`Issuer figures: ${Object.keys(entries).length} of ${ETP_SOURCES.length}.`);
for (const [k, e] of Object.entries(entries)) console.log(`- ${k}: ${e.amount.toLocaleString("en-US", { maximumFractionDigits: 2 })} as of ${e.as_of}${e.stale ? " (stale)" : ""}`);
