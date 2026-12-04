// Bitcoin held by the ETFs and treasury companies in data/registry/btc/, read from the chain
// through the public Esplora API (mempool.space, blockstream.info as fallback), next to what each one discloses. Writes data/onchain/btc.json
// and appends one point per day to data/onchain/btc-history.json.
// Disclosed: CoinGecko /public_treasury holdings (from data/coingecko/mnav.json) for companies,
// issuer figures copied by hand into data/etf/crosschain-manual.json ("<entity_id>:bitcoin") for ETFs.
import { existsSync, readdirSync } from "node:fs";
import { isoDay, readJson, writeJson } from "./lib/io.ts";
import type { RegistryEntity } from "./lib/registry.ts";
import { esplora as get } from "./lib/esplora.ts";

const DIR = "data/registry/btc";
const OUT = "data/onchain/btc.json";
const HISTORY = "data/onchain/btc-history.json";
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

type Stats = { funded_txo_sum: number; spent_txo_sum: number; tx_count: number };
type Tx = { vin: { prevout?: { scriptpubkey_address?: string; value: number } }[]; vout: { scriptpubkey_address?: string; value: number }[] };

/**
 * Where a UTXO chain stands now. From an emptied address, follows each spend to the largest output at a fresh address
 * (five transactions or fewer), step by step to the address that holds the coins. Payouts go to busy addresses
 * (exchanges, redemption accounts) or to addresses already in the registry, which are read anyway, so the chain skips
 * them and keeps only what stayed in custody. It ends without a result when no output of at least 0.01 BTC goes to a
 * fresh address.
 */
async function follow(start: string, known: Set<string>): Promise<{ address: string; btc: number; tx_count: number } | null> {
  let addr = start;
  for (let step = 0; step < 40; step++) {
    const txs = await get<Tx[]>(`/address/${addr}/txs`);
    const spend = txs.find((t) => t.vin.some((v) => v.prevout?.scriptpubkey_address === addr));
    if (!spend) return null;
    const outs = spend.vout
      .filter((o) => o.scriptpubkey_address && o.value >= 1e6 && !known.has(o.scriptpubkey_address))
      .sort((x, y) => y.value - x.value)
      .slice(0, 3);
    let next: { address: string; s: Stats } | null = null;
    for (const o of outs) {
      const s = (await get<{ chain_stats: Stats }>(`/address/${o.scriptpubkey_address}`)).chain_stats;
      if (s.tx_count <= 5) {
        next = { address: o.scriptpubkey_address!, s };
        break;
      }
      await sleep(150);
    }
    if (!next) return null;
    addr = next.address;
    const btc = (next.s.funded_txo_sum - next.s.spent_txo_sum) / 1e8;
    if (btc > 0.01) return { address: addr, btc, tx_count: next.s.tx_count };
    await sleep(150);
  }
  return null;
}
type Disclosed = { btc: number; as_of: string | null; source: "coingecko" | "issuer"; source_url: string | null; via?: string };

const mnav = readJson<{ fetched_at: string; companies: { id: string; holdings: { coin: string; amount: number }[] }[]; governments?: { id: string; holdings: { coin: string; amount: number }[] }[] }>("data/coingecko/mnav.json");
const cgEntities = [...(mnav?.companies ?? []), ...(mnav?.governments ?? [])];
// issuer figures: read automatically (fetch-etps.ts) or copied by hand; the automatic one wins when both exist
const manual = {
  ...(readJson<{ entries: Record<string, { amount: number; as_of: string; source_url: string; via?: string }> }>("data/etf/crosschain-manual.json")?.entries ?? {}),
  ...(readJson<{ entries: Record<string, { amount: number; as_of: string; source_url: string; via?: string }> }>("data/etf/crosschain-issuer.json")?.entries ?? {}),
};

function disclosed(e: RegistryEntity): Disclosed | null {
  // a company whose own newer figure is recorded by hand (disclosure.source "issuer") is compared with that, not CoinGecko's
  const own = e.disclosure?.source === "issuer" ? manual[`${e.entity_id}:bitcoin`] : undefined;
  if (own) return { btc: own.amount, as_of: own.as_of, source: "issuer", source_url: own.source_url, ...(own.via ? { via: own.via } : {}) };
  if (e.coingecko_entity_id) {
    const btc = cgEntities.find((c) => c.id === e.coingecko_entity_id)?.holdings.find((h) => h.coin === "bitcoin")?.amount;
    if (btc) return { btc, as_of: mnav!.fetched_at.slice(0, 10), source: "coingecko", source_url: null };
  }
  const m = manual[`${e.entity_id}:bitcoin`];
  return m ? { btc: m.amount, as_of: m.as_of, source: "issuer", source_url: m.source_url, ...(m.via ? { via: m.via } : {}) } : null;
}

const files = existsSync(DIR) ? readdirSync(DIR).filter((f) => f.endsWith(".json")) : [];
const height = await get<number>("/blocks/tip/height");
const entities = [];
const problems: string[] = [];
for (const f of files) {
  const e = readJson<RegistryEntity>(`${DIR}/${f}`)!;
  const addresses: { address: string; btc: number; tx_count: number; followed_from?: string }[] = [];
  const known = new Set(e.wallets.map((w) => w.address));
  for (const w of e.wallets) {
    try {
      const a = await get<{ chain_stats: Stats }>(`/address/${w.address}`);
      const btc = (a.chain_stats.funded_txo_sum - a.chain_stats.spent_txo_sum) / 1e8;
      addresses.push({ address: w.address, btc, tx_count: a.chain_stats.tx_count });
      const tip = w.follow && btc < 0.01 ? await follow(w.address, known) : null;
      if (tip) {
        known.add(tip.address);
        addresses.push({ ...tip, followed_from: w.address });
      }
    } catch (err) {
      problems.push(`${e.entity_id} ${w.address}: ${(err as Error).message}`);
    }
    await sleep(150);
  }
  if (addresses.filter((a) => !a.followed_from).length < e.wallets.length) continue; // an incomplete total would understate holdings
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
