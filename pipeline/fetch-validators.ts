// Names and stake of the validators our entities delegate to, from Solana itself:
// getVoteAccounts (stake, commission, identity) and the on-chain validator info
// published through the Config program (name, website, icon). The country of each node comes from its gossip address
// (getClusterNodes) in DB-IP Lite (IP geolocation by DB-IP, https://db-ip.com, CC BY 4.0), downloaded only when an
// address is new.
import { existsSync, readdirSync } from "node:fs";
import { gunzipSync } from "node:zlib";
import { readJson, writeJson } from "./lib/io.ts";
import { LAMPORTS_PER_SOL, RpcUnavailableError, rpc } from "./lib/solana.ts";

const CONFIG_PROGRAM = "Config1111111111111111111111111111111111111";

type Vote = { votePubkey: string; nodePubkey: string; activatedStake: number; commission: number };
type InfoAccount = {
  account: { data: { parsed?: { type: string; info: { keys: { pubkey: string; signer: boolean }[]; configData: Record<string, string> } } } };
};

const ENT = "data/onchain/entities";
const used = new Set<string>();
for (const f of existsSync(ENT) ? readdirSync(ENT) : []) {
  for (const v of readJson<{ validators: { voter: string }[] }>(`${ENT}/${f}`)?.validators ?? []) used.add(v.voter);
}

type Row = { name: string | null; website: string | null; icon: string | null; identity: string; ip?: string | null; country?: string | null };
const OUT = "data/onchain/validators.json";
const previous = readJson<{ validators: Record<string, Row> }>(OUT)?.validators ?? {};

const votes = await rpc<{ current: Vote[]; delinquent: Vote[] }>("getVoteAccounts", [{ commitment: "finalized" }], 6 * 60 * 60 * 1000);
// When no RPC serves getProgramAccounts, the names from the last snapshot stay.
const infos = await rpc<InfoAccount[]>("getProgramAccounts", [CONFIG_PROGRAM, { encoding: "jsonParsed" }], 24 * 60 * 60 * 1000).catch((err: Error) => {
  if (!(err instanceof RpcUnavailableError)) throw err;
  console.warn(`Validator info not read (${err.message}), keeping the last names.`);
  return null;
});

// Validator info is keyed by the validator identity (the signer key).
const byIdentity = new Map<string, Record<string, string>>();
for (const a of infos ?? []) {
  const p = a.account.data.parsed;
  if (p?.type !== "validatorInfo") continue;
  const identity = p.info.keys.find((k) => k.signer)?.pubkey;
  if (identity) byIdentity.set(identity, p.info.configData);
}
for (const row of infos ? [] : Object.values(previous)) {
  byIdentity.set(row.identity, { name: row.name ?? "", website: row.website ?? "", iconUrl: row.icon ?? "" });
}

const all = [...votes.current.map((v) => ({ ...v, delinquent: false })), ...votes.delinquent.map((v) => ({ ...v, delinquent: true }))];

// Gossip addresses look like 1.2.3.4:8001, or [2001:db8::1]:8001 for IPv6.
const nodes = await rpc<{ pubkey: string; gossip: string | null }[]>("getClusterNodes", [], 6 * 60 * 60 * 1000).catch(() => []);
const gossip = new Map(nodes.map((n) => [n.pubkey, n.gossip ? (n.gossip.startsWith("[") ? n.gossip.slice(1, n.gossip.indexOf("]")) : n.gossip.split(":")[0]) : null]));
const ipv4 = (ip: string) => {
  const p = ip.split(".").map(Number);
  return p.length === 4 && p.every((n) => Number.isInteger(n) && n >= 0 && n < 256) ? p[0] * 2 ** 24 + p[1] * 2 ** 16 + p[2] * 2 ** 8 + p[3] : null;
};
const known = new Map(Object.values(previous).flatMap((r) => (r.ip && r.country ? [[r.ip, r.country] as const] : [])));

/** Country codes (ISO 3166-1 alpha-2, lower case) of IPv4 addresses, from this month's DB-IP Lite file or last month's. */
async function countries(ips: string[]): Promise<Map<string, string>> {
  const out = new Map<string, string>();
  const want = ips.flatMap((ip) => {
    const n = ipv4(ip);
    return n === null ? [] : [[ip, n] as const];
  });
  if (!want.length) return out;
  let gz: Buffer | null = null;
  for (const back of [0, 1]) {
    const d = new Date();
    d.setUTCDate(1);
    d.setUTCMonth(d.getUTCMonth() - back);
    const res = await fetch(`https://download.db-ip.com/free/dbip-country-lite-${d.toISOString().slice(0, 7)}.csv.gz`, { signal: AbortSignal.timeout(60_000) }).catch(() => null);
    if (res?.ok) {
      gz = Buffer.from(await res.arrayBuffer());
      break;
    }
  }
  if (!gz) return out;
  for (const line of gunzipSync(gz).toString("utf8").split("\n")) {
    const [a, b, c] = line.replaceAll('"', "").split(",");
    const lo = a ? ipv4(a) : null;
    const hi = b ? ipv4(b) : null;
    if (lo === null || hi === null || !c) continue;
    const code = c.trim().toLowerCase();
    for (const [ip, n] of want) if (n >= lo && n <= hi && /^[a-z]{2}$/.test(code) && code !== "zz") out.set(ip, code);
  }
  return out;
}
const fresh = [...new Set(all.filter((v) => used.has(v.votePubkey)).flatMap((v) => gossip.get(v.nodePubkey) ?? []))].filter((ip) => !known.has(ip));
for (const [ip, code] of await countries(fresh)) known.set(ip, code);
const totalStake = all.reduce((a, v) => a + v.activatedStake, 0);
const validators: Record<string, unknown> = {};
for (const v of all) {
  if (!used.has(v.votePubkey)) continue;
  const info = byIdentity.get(v.nodePubkey);
  validators[v.votePubkey] = {
    name: info?.name?.trim() || null,
    website: info?.website?.trim() || null,
    icon: info?.iconUrl?.trim() || null,
    identity: v.nodePubkey,
    // a node not in gossip right now keeps the address it was last seen at
    ip: gossip.get(v.nodePubkey) ?? previous[v.votePubkey]?.ip ?? null,
    country: known.get(gossip.get(v.nodePubkey) ?? previous[v.votePubkey]?.ip ?? "") ?? null,
    commission: v.commission,
    activated_stake_sol: Math.round(v.activatedStake / LAMPORTS_PER_SOL),
    delinquent: v.delinquent,
  };
}

writeJson(OUT, {
  note: "Validators that tracked entities delegate to. Names are self-published by each validator on-chain (Config program validator info).",
  fetched_at: new Date().toISOString(),
  network_active_stake_sol: Math.round(totalStake / LAMPORTS_PER_SOL),
  validators,
});
const named = Object.values(validators).filter((v) => (v as { name: string | null }).name).length;
const placed = Object.values(validators).filter((v) => (v as { country: string | null }).country).length;
console.log(`Validators: ${Object.keys(validators).length} of ${used.size} used found, ${named} with a published name, ${placed} with a country.`);
