// Bitcoin held by the ETFs and treasury companies in data/registry/btc/, read from the chain
// through the public Esplora API (mempool.space, blockstream.info as fallback), next to what each one discloses. Writes data/onchain/btc.json
// and appends one point per day to data/onchain/btc-history.json.
// Disclosed: Coingecko /public_treasury holdings (from data/coingecko/mnav.json) for companies,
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
type Tx = {
  status?: { confirmed: boolean };
  vin: { prevout?: { scriptpubkey_address?: string; value: number } }[];
  vout: { scriptpubkey_address?: string; value: number }[];
};
type Tip = { address: string; btc: number; tx_count: number };
const MIN = 1e6; // 0.01 BTC in satoshis
const held = (s: Stats) => s.funded_txo_sum - s.spent_txo_sum;
const sent = (t: Tx, a: string) => t.vin.reduce((s, v) => s + (v.prevout?.scriptpubkey_address === a ? v.prevout.value : 0), 0);
const got = (t: Tx, a: string) => t.vout.reduce((s, o) => s + (o.scriptpubkey_address === a ? o.value : 0), 0);

async function newestSpend(a: string): Promise<Tx | null> {
  return (await get<Tx[]>(`/address/${a}/txs`)).find((t) => sent(t, a) > 0) ?? null;
}

/**
 * Sweeps among an address's recent transactions: spends that took at least 1 BTC and 90% of what it held just
 * before. A vault that still receives creations keeps a balance, so its moves to fresh custody show up this way.
 */
async function sweeps(a: string, balance: number): Promise<Tx[]> {
  const found: Tx[] = [];
  let after = balance;
  for (const t of await get<Tx[]>(`/address/${a}/txs`)) {
    if (t.status && !t.status.confirmed) continue; // not in the confirmed balance yet
    const out = sent(t, a) - got(t, a);
    const before = after + out;
    if (out >= 100 * MIN && out >= 0.9 * before) found.push(t);
    after = before;
  }
  return found;
}

/**
 * Where coins sit after a custody move. A custodian often splits a sweep over several fresh addresses: a peel chain
 * that parks a lot at a new address and sends the rest on. From the spend, every output of at least 0.01 BTC at a
 * fresh address (five transactions or fewer) is walked: one that still holds coins is a tip, one that spent them is
 * followed in turn. Payouts go to busy addresses (exchanges, redemption accounts) or to addresses already in the
 * registry, which are read anyway, so the walk skips them and keeps only what stayed in custody. The addresses the coins
 * passed through go into `through`, so the transfer reader counts the move as the holder's own.
 */
async function walk(spend: Tx, seen: Set<string>, through: string[]): Promise<Tip[]> {
  const tips: Tip[] = [];
  const queue = [spend];
  for (let reads = 0; queue.length && reads < 80; ) {
    for (const o of queue.shift()!.vout) {
      const a = o.scriptpubkey_address;
      if (!a || o.value < MIN || seen.has(a)) continue;
      seen.add(a);
      const s = (await get<{ chain_stats: Stats }>(`/address/${a}`)).chain_stats;
      reads++;
      await sleep(150);
      if (s.tx_count > 5) continue;
      if (held(s) >= MIN) tips.push({ address: a, btc: held(s) / 1e8, tx_count: s.tx_count });
      else {
        through.push(a);
        const next = await newestSpend(a);
        reads++;
        if (next) queue.push(next);
      }
    }
  }
  return tips;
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
  // a company whose own newer figure is recorded by hand (disclosure.source "issuer") is compared with that, not Coingecko's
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
// tips found by earlier reads are read again, so coins stay counted once their move has left the recent transactions
const earlier = readJson<{ entities: { id: string; addresses: { address: string; followed_from?: string }[] }[] }>(OUT);
const entities = [];
const problems: string[] = [];
for (const f of files) {
  const e = readJson<RegistryEntity>(`${DIR}/${f}`)!;
  const addresses: { address: string; btc: number; tx_count: number; followed_from?: string }[] = [];
  const through: string[] = [];
  const seen = new Set(e.wallets.map((w) => w.address));
  const follow = async (spend: Tx | null, from: string) => {
    for (const tip of spend ? await walk(spend, seen, through) : []) addresses.push({ ...tip, followed_from: from });
  };
  let complete = true;
  for (const w of e.wallets) {
    try {
      const s = (await get<{ chain_stats: Stats }>(`/address/${w.address}`)).chain_stats;
      addresses.push({ address: w.address, btc: held(s) / 1e8, tx_count: s.tx_count });
      if (w.follow && held(s) < MIN) await follow(await newestSpend(w.address), w.address);
      else if (w.follow) for (const t of await sweeps(w.address, held(s))) await follow(t, w.address);
    } catch (err) {
      complete = false;
      problems.push(`${e.entity_id} ${w.address}: ${(err as Error).message}`);
    }
    await sleep(150);
  }
  for (const p of earlier?.entities.find((x) => x.id === e.entity_id)?.addresses ?? []) {
    if (!complete || !p.followed_from || seen.has(p.address)) continue;
    seen.add(p.address);
    try {
      const s = (await get<{ chain_stats: Stats }>(`/address/${p.address}`)).chain_stats;
      if (held(s) >= MIN) addresses.push({ address: p.address, btc: held(s) / 1e8, tx_count: s.tx_count, followed_from: p.followed_from });
      else await follow(await newestSpend(p.address), p.followed_from);
    } catch (err) {
      complete = false;
      problems.push(`${e.entity_id} ${p.address}: ${(err as Error).message}`);
    }
    await sleep(150);
  }
  if (!complete) continue; // an incomplete total would understate holdings; the previous reading stays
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
    ...(through.length ? { followed_through: through } : {}),
  });
}

if (!entities.length) {
  console.log("No Bitcoin balances fetched, keeping the previous file.");
  process.exit(0);
}
for (const p of earlier?.entities ?? []) if (!entities.some((e) => e.id === p.id)) entities.push(p as (typeof entities)[number]);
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
