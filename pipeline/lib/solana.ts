import { createHash } from "node:crypto";
import { heliusKey } from "./env.ts";
import { readJson, writeJson } from "./io.ts";

// Helius free plan: every call costs credits, so responses are cached on disk
// (default 1 hour) and getProgramAccounts is only used with tight filters.
const RPC = `https://mainnet.helius-rpc.com/?api-key=${heliusKey()}`;
const CACHE_DIR = ".cache/solana";
const MIN_GAP_MS = 120;

export const LAMPORTS_PER_SOL = 1_000_000_000;
export const STAKE_PROGRAM = "Stake11111111111111111111111111111111111111";
export const SYSTEM_PROGRAM = "11111111111111111111111111111111";
const U64_MAX = "18446744073709551615";

// calls start at least MIN_GAP_MS apart, so a few workers can wait on responses at the same time
let nextSlot = 0;
let calls = 0;
export const rpcCalls = () => calls;

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** JSON-RPC call to Helius. The API key never appears in errors or logs. */
export async function rpc<T>(method: string, params: unknown[], ttlMs = 60 * 60 * 1000): Promise<T> {
  const id = createHash("sha1").update(JSON.stringify([method, params])).digest("hex");
  const cacheFile = `${CACHE_DIR}/${id}.json`;
  const cached = readJson<{ at: number; result: T }>(cacheFile);
  if (cached && Date.now() - cached.at < ttlMs) return cached.result;

  for (let attempt = 0; ; attempt++) {
    const at = Math.max(Date.now(), nextSlot);
    nextSlot = at + MIN_GAP_MS;
    if (at > Date.now()) await sleep(at - Date.now());
    calls++;
    const res = await fetch(RPC, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }),
    });
    if ((res.status === 429 || res.status >= 500) && attempt < 4) {
      await sleep(1500 * 2 ** attempt);
      continue;
    }
    if (!res.ok) throw new Error(`Helius ${method}: HTTP ${res.status}`);
    const body = (await res.json()) as { result?: T; error?: { code: number; message: string } };
    if (body.error) throw new Error(`Helius ${method}: ${body.error.code} ${body.error.message}`);
    writeJson(cacheFile, { at: Date.now(), result: body.result });
    return body.result as T;
  }
}

export type ParsedAccount = {
  lamports: number;
  owner: string;
  data: { parsed?: { type: string; info: Record<string, any> }; program?: string } | [string, string];
} | null;

/** getMultipleAccounts in chunks of 100, jsonParsed. Returns accounts in input order. */
export async function getAccounts(addresses: string[]): Promise<{ slot: number; accounts: ParsedAccount[] }> {
  const accounts: ParsedAccount[] = [];
  let slot = 0;
  for (let i = 0; i < addresses.length; i += 100) {
    const r = await rpc<{ context: { slot: number }; value: ParsedAccount[] }>("getMultipleAccounts", [
      addresses.slice(i, i + 100),
      { encoding: "jsonParsed", commitment: "finalized" },
    ]);
    slot = Math.max(slot, r.context.slot);
    accounts.push(...r.value);
  }
  return { slot, accounts };
}

export type StakeInfo = {
  address: string;
  lamports: number;
  staker: string;
  withdrawer: string;
  voter: string | null;
  /** active: delegated and not deactivating. A deactivated account keeps its old delegation amount, so it is not counted as stake. */
  status: "active" | "deactivated" | "undelegated";
  delegated_lamports: number;
  activation_epoch: string | null;
  deactivation_epoch: string | null;
};

export function parseStake(address: string, acc: NonNullable<ParsedAccount>): StakeInfo | null {
  const parsed = Array.isArray(acc.data) ? undefined : acc.data.parsed;
  if (!parsed || (parsed.type !== "delegated" && parsed.type !== "initialized")) return null;
  const meta = parsed.info.meta;
  const del = parsed.info.stake?.delegation;
  const status = !del ? "undelegated" : del.deactivationEpoch === U64_MAX ? "active" : "deactivated";
  return {
    address,
    lamports: acc.lamports,
    staker: meta.authorized.staker,
    withdrawer: meta.authorized.withdrawer,
    voter: del?.voter ?? null,
    status,
    delegated_lamports: status === "active" ? Number(del.stake) : 0,
    activation_epoch: del?.activationEpoch ?? null,
    deactivation_epoch: del?.deactivationEpoch ?? null,
  };
}

/** Stake accounts whose withdraw authority is `owner` (offset 44 in the stake account layout). */
export async function stakeAccountsByWithdrawer(owner: string): Promise<StakeInfo[]> {
  const res = await rpc<{ pubkey: string; account: NonNullable<ParsedAccount> }[]>("getProgramAccounts", [
    STAKE_PROGRAM,
    { encoding: "jsonParsed", commitment: "finalized", filters: [{ dataSize: 200 }, { memcmp: { offset: 44, bytes: owner } }] },
  ]);
  return res.map((r) => parseStake(r.pubkey, r.account)).filter((s): s is StakeInfo => s !== null);
}
