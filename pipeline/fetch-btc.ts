// Bitcoin held by the ETFs and treasury companies in data/registry/btc/, read from the chain
// through the public Esplora API (mempool.space, blockstream.info as fallback), next to what each one discloses. Writes data/onchain/btc.json
// and appends one point per day to data/onchain/btc-history.json.
// Disclosed: CoinGecko /public_treasury holdings (from data/coingecko/mnav.json) for companies,
// issuer figures copied by hand into data/etf/crosschain-manual.json ("<entity_id>:bitcoin") for ETFs.
import { existsSync, readdirSync } from "node:fs";
import { isoDay, readJson, writeJson } from "./lib/io.ts";
import type { RegistryEntity } from "./lib/registry.ts";

const DIR = "data/registry/btc";
const APIS = ["https://mempool.space/api", "https://blockstream.info/api"];
const OUT = "data/onchain/btc.json";
const HISTORY = "data/onchain/btc-history.json";
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

type Stats = { funded_txo_sum: number; spent_txo_sum: number; tx_count: number };
type Disclosed = { btc: number; as_of: string | null; source: "coingecko" | "issuer"; source_url: string | null };

/** GET from the first Esplora host that answers; a host that fails is skipped for the rest of the run. */
let host = 0;
async function get<T>(path: string): Promise<T> {
  for (let attempt = 0; ; attempt++) {
    const res = await fetch(`${APIS[host]}${path}`, { headers: { "user-agent": "proof-of-treasury" }, signal: AbortSignal.timeout(15_000) }).catch((err: Error) => err);
    if (!(res instanceof Error) && res.ok) return (path.endsWith("/height") ? Number(await res.text()) : await res.json()) as T;
    const status = res instanceof Error ? 0 : res.status;
    if (status === 0 && host < APIS.length - 1) {
      host++; // host unreachable: switch for good
      continue;
    }
    if (attempt >= 4 || (status !== 0 && status !== 429 && status < 500)) throw new Error(res instanceof Error ? res.message : `HTTP ${status} for ${path}`);
    await sleep(2000 * (attempt + 1));
  }
}

const mnav = readJson<{ fetched_at: string; companies: { id: string; holdings: { coin: string; amount: number }[] }[] }>("data/coingecko/mnav.json");
const manual = readJson<{ entries: Record<string, { amount: number; as_of: string; source_url: string }> }>("data/etf/crosschain-manual.json")?.entries ?? {};

function disclosed(e: RegistryEntity): Disclosed | null {
  if (e.coingecko_entity_id) {
    const btc = mnav?.companies.find((c) => c.id === e.coingecko_entity_id)?.holdings.find((h) => h.coin === "bitcoin")?.amount;
    if (btc) return { btc, as_of: mnav!.fetched_at.slice(0, 10), source: "coingecko", source_url: null };
  }
  const m = manual[`${e.entity_id}:bitcoin`];
  return m ? { btc: m.amount, as_of: m.as_of, source: "issuer", source_url: m.source_url } : null;
}

const files = existsSync(DIR) ? readdirSync(DIR).filter((f) => f.endsWith(".json")) : [];
const height = await get<number>("/blocks/tip/height");
const entities = [];
const problems: string[] = [];
for (const f of files) {
  const e = readJson<RegistryEntity>(`${DIR}/${f}`)!;
  const addresses = [];
  for (const w of e.wallets) {
    try {
      const a = await get<{ chain_stats: Stats }>(`/address/${w.address}`);
      addresses.push({ address: w.address, btc: (a.chain_stats.funded_txo_sum - a.chain_stats.spent_txo_sum) / 1e8, tx_count: a.chain_stats.tx_count });
    } catch (err) {
      problems.push(`${e.entity_id} ${w.address}: ${(err as Error).message}`);
    }
    await sleep(150);
  }
  if (addresses.length < e.wallets.length) continue; // an incomplete total would understate holdings
  addresses.sort((a, b) => b.btc - a.btc);
  const onchain = addresses.reduce((s, a) => s + a.btc, 0);
  const d = disclosed(e);
  entities.push({
    id: e.entity_id,
    name: e.name,
    kind: e.kind,
    ticker: e.ticker,
    coingecko_entity_id: e.coingecko_entity_id,
    disclosed: d,
    onchain_btc: onchain,
    coverage: d ? onchain / d.btc : null,
    addresses,
  });
}

if (!entities.length) {
  console.log("No Bitcoin balances fetched, keeping the previous file.");
  process.exit(0);
}
const prev = readJson<{ entities: { id: string }[] }>(OUT);
for (const p of prev?.entities ?? []) if (!entities.some((e) => e.id === p.id)) entities.push(p as (typeof entities)[number]);
entities.sort((a, b) => (b.disclosed?.btc ?? b.onchain_btc) - (a.disclosed?.btc ?? a.onchain_btc));

writeJson(OUT, {
  note: "Confirmed balances of attributed Bitcoin addresses, read through the public mempool.space API.",
  source: "https://mempool.space/docs/api/rest",
  fetched_at: new Date().toISOString(),
  block_height: height,
  entities,
});

const day = isoDay(Date.now());
const history = readJson<Record<string, [string, number, number | null][]>>(HISTORY) ?? {};
for (const e of entities) {
  const points = (history[e.id] ?? []).filter((p) => p[0] !== day);
  points.push([day, Math.round(e.onchain_btc * 1e8) / 1e8, e.disclosed?.btc ?? null]);
  history[e.id] = points;
}
writeJson(HISTORY, history);

console.log(`Bitcoin: ${entities.length} entities at block ${height}.`);
for (const e of entities) console.log(`- ${e.id}: ${e.onchain_btc.toFixed(2)} BTC on-chain${e.disclosed ? `, ${e.disclosed.btc} disclosed (${((e.coverage ?? 0) * 100).toFixed(1)}%)` : ""}`);
if (problems.length) console.log(`Problems (${problems.length}):\n- ${problems.slice(0, 10).join("\n- ")}`);
