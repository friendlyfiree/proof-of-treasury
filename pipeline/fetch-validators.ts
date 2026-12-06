// Names and stake of the validators our entities delegate to, from Solana itself:
// getVoteAccounts (stake, commission, identity) and the on-chain validator info
// published through the Config program (name, website, icon).
import { existsSync, readdirSync } from "node:fs";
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

type Row = { name: string | null; website: string | null; icon: string | null; identity: string };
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
console.log(`Validators: ${Object.keys(validators).length} of ${used.size} used found, ${named} with a published name.`);
