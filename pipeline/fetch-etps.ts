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
  return m ? `${m[3]}-${String(MONTHS.findIndex((x) => x.startsWith(m[1].slice(0, 3))) + 1).padStart(2, "0")}-${m[2].padStart(2, "0")}` : "";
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
  const urls = [src.data_url].flat();
  const one = urls[0];
  switch (src.method) {
    case "21shares_api": {
      const { data } = JSON.parse(await page(one)) as { data: { valuation_date: string; total_units_outstanding: number; constituents: { ticker: string; coin_entitlement_per_share: number }[] } };
      const c = data.constituents.find((x) => x.ticker === src.symbol);
      if (!c) throw new Error(`no ${src.symbol} constituent`);
      return { amount: c.coin_entitlement_per_share * data.total_units_outstanding, as_of: data.valuation_date, source_url: src.page_url, note: "coin per share times shares outstanding" };
    }
    case "hashdex": {
      // "As of December 2, 2026 Name Shares Price Weight BTC Bitcoin 4,123.90 59,622.85 71.28% ..."
      const t = text(await page(one));
      const table = t.match(/As of (\w+ \d{1,2}, \d{4}) Name Shares Price Weight (.{0,2000})/);
      const amount = num(table?.[2].match(new RegExp(String.raw`\b${src.symbol} \S+ ([\d,.]+) [\d,.]+ [\d.]+%`))?.[1]);
      if (!table || !amount) throw new Error(`holdings table not found (layout changed?)`);
      return { amount, as_of: longDate(table[1]), source_url: src.page_url };
    }
    case "ishares": {
      // "Series Value as of 02/Dec/2026 USD 1,227,201,105 ... Index Level as of 02/Dec/2026 USD 59,396.63"
      const t = text(await page(one));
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
      const t = text(await page(one));
      const asOf = t.match(/Holdings Data as of:? (\d{2}\/\d{2}\/\d{4})/)?.[1];
      const row = t.match(new RegExp(String.raw`\b${src.symbol} \$([\d,.]+) [-+]?[\d.]+% \$[\d.]+[KMBT]? \$([\d,.]+) [\d.]+%`));
      const price = num(row?.[1]);
      const value = num(row?.[2]);
      if (!asOf || !price || !value) throw new Error("holdings table not found (layout changed?)");
      return { amount: value / price, as_of: usDate(asOf), source_url: src.page_url, note: "market value divided by price, both from the issuer's holdings table" };
    }
    case "virtune": {
      // "Product Statistics Last updated Dec 2, 2026 ... Collateral in custody 991.23 BTC"
      const t = text(await page(one));
      const asOf = t.match(/Last updated (\w{3,9} \d{1,2}, \d{4})/)?.[1];
      const amount = num(t.match(new RegExp(String.raw`Collateral in custody ([\d,.]+) ${src.symbol}\b`))?.[1]);
      if (asOf && amount) return { amount, as_of: longDate(asOf), source_url: src.page_url, note: "collateral in custody, from the issuer's product page" };
      // Staking products show no collateral line: "ETPs outstanding 29,064,000 NAV per unit $0.76 SOL per ETP 0.01054367"
      const units = num(t.match(/ETPs outstanding ([\d,]+)/)?.[1]);
      const per = num(t.match(new RegExp(String.raw`${src.symbol} per ETP ([\d.]+)`))?.[1]);
      if (!asOf || !units || !per) throw new Error("collateral or units outstanding not found (layout changed?)");
      return { amount: units * per, as_of: longDate(asOf), source_url: src.page_url, note: `ETPs outstanding times ${src.symbol} per ETP, both from the issuer's product page` };
    }
    case "bitwise_eu": {
      // "Assets under Management Last updated: 03-12-2026 16:04:33 ... AUM in Cold-Storage SOL 142,495.41"
      const t = text(await page(one));
      const amount = num(t.match(/AUM in Cold-Storage \w+ ([\d,.]+)/)?.[1]);
      const d = t.match(/Last updated:? (\d{2})-(\d{2})-(\d{4})(?:(?!Last updated).){0,160}AUM in Cold-Storage/);
      if (!amount || !d) throw new Error("assets in cold storage not found (layout changed?)");
      return { amount, as_of: `${d[3]}-${d[2]}-${d[1]}`, source_url: src.page_url, note: "assets in cold storage, from the issuer's product page" };
    }
    case "3iq": {
      // "Units Outstanding 2344194 ‡ Units per ETH 61.5199 ‡ ETH per Unit 0.0162549 ‡ ... Key facts & terms ... ‡ December 10, 2026".
      // The "‡ As of" lines higher up date the returns tables, which stop at the last month end.
      const t = text(await page(one));
      const units = num(t.match(/Units Outstanding ([\d,]+)/)?.[1]);
      const per = num(t.match(new RegExp(String.raw`${src.symbol} per Unit ([\d.]+)`))?.[1]);
      const asOf = t.match(/Key facts .{0,600}?‡ (\w+ \d{1,2}, \d{4})/)?.[1];
      if (!units || !per || !asOf) throw new Error("units outstanding or coin per unit not found (layout changed?)");
      return { amount: units * per, as_of: longDate(asOf), source_url: src.page_url, note: `units outstanding times ${src.symbol} per unit, both from the issuer's fund page` };
    }
    case "digitalx": {
      // The fund page links a daily portfolio file: "2,BITCOIN,,BTCBRR,20261203,BTXX,AU0000340655,327.7633,+,..."
      const files = [...(await page(one)).matchAll(/https:\/\/www\.digitalx\.com\/wp-content\/uploads\/[\d/]+BTXX\.ETF_\.(\d{8})\.csv/g)].sort((a, b) => b[1].localeCompare(a[1]));
      if (!files.length) throw new Error("portfolio file link not found (layout changed?)");
      const row = (await page(files[0][0])).split(/\r?\n/).map((l) => l.split(",")).find((c) => c[1] === "BITCOIN");
      const amount = num(row?.[7]);
      if (!row || !amount) throw new Error("no BITCOIN line in the portfolio file");
      return { amount, as_of: `${row[4].slice(0, 4)}-${row[4].slice(4, 6)}-${row[4].slice(6, 8)}`, source_url: files[0][0], note: "bitcoin line of the fund's daily portfolio file" };
    }
    case "dda": {
      // {"isin":"DE000A3GK2N1","date":"2026-12-03","nav":5.1645,"notesOutstanding":2145000.0,"totalAssets":11077832.2}
      const j = JSON.parse(await page(one)) as { date?: string; nav?: number; notesOutstanding?: number };
      if (!j.notesOutstanding || !j.nav || !j.date) throw new Error("notes outstanding or NAV missing (endpoint changed?)");
      // Each note held 0.0001 BTC at launch (15 Apr 2021); the 0.95% yearly fee comes out of that entitlement.
      const per = 0.0001 * (1 - 0.0095) ** ((Date.parse(j.date) - Date.parse("2021-04-15")) / (365.25 * 86_400_000));
      // NAV = entitlement x bitcoin price: the implied price must be close to Coingecko's, or the entitlement is off
      const btc = readJson<{ prices: Record<string, { usd: number | null }> }>("data/coingecko/mnav.json")?.prices.bitcoin?.usd;
      if (btc && Math.abs(j.nav / per / btc - 1) > 0.08) throw new Error(`NAV implies BTC at ${Math.round(j.nav / per)}, Coingecko has ${btc}: entitlement formula is off`);
      return { amount: j.notesOutstanding * per, as_of: j.date, source_url: src.page_url, note: "notes outstanding from the issuer's product page times the bitcoin per note (0.0001 at launch, less the 0.95% yearly fee), checked against the NAV" };
    }
    case "nxtassets": {
      // German product page: "Anteile im Umlauf 541.701 ... Bezugswert 0,00098063 ... vom 02.12.2026"
      let amount = 0;
      const dates: string[] = [];
      for (const url of urls) {
        const t = text(await page(url));
        const units = Number(t.match(/Anteile im Umlauf ([\d.]+)/)?.[1].replace(/\./g, ""));
        const per = Number(t.match(/Bezugswert ([\d,]+)/)?.[1].replace(",", "."));
        const d = t.match(/vom (\d{2})\.(\d{2})\.(\d{4})/);
        if (!units || !per || !d) throw new Error(`units or entitlement not found on ${url} (layout changed?)`);
        amount += units * per;
        dates.push(`${d[3]}-${d[2]}-${d[1]}`);
      }
      const what = "units outstanding times the coin entitlement (Bezugswert)";
      return { amount, as_of: dates.sort()[0], source_url: src.page_url, note: urls.length > 1 ? `${what}, added up over the issuer's ${urls.length} ${src.symbol} products` : `${what}, from the issuer's page` };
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
