import { createHash } from "node:crypto";
import { writeFileSync } from "node:fs";
import { solanaProviders } from "./env.ts";
import { readJson, writeJson } from "./io.ts";

// Free plans: every call costs credits, so responses are cached on disk
// (default 1 hour) and getProgramAccounts is only used with tight filters.
// The configured RPC first, then the backup; the next one is tried only on 429, 5xx, 401, 403 or no answer.
const PROVIDERS = solanaProviders();
const CACHE_DIR = ".cache/solana";
const MIN_GAP_MS = 120;
const MAX_GAP_MS = 2_000;
const TIMEOUT_MS = 45_000;
const ATTEMPTS = 5;

export const LAMPORTS_PER_SOL = 1_000_000_000;
export const STAKE_PROGRAM = "Stake11111111111111111111111111111111111111";
export const SYSTEM_PROGRAM = "11111111111111111111111111111111";
const U64_MAX = "18446744073709551615";

// calls start at least `gap` apart, so a few workers can wait on responses at the same time. A rate limit (429)
// doubles the gap, up to MAX_GAP_MS; each answer narrows it back towards MIN_GAP_MS.
let gap = MIN_GAP_MS;
let nextSlot = 0;
let calls = 0;
export const rpcCalls = () => calls;

/** Calls each provider answered, and owners whose known stake accounts were read instead, for data/status.json. */
const served: Record<string, number> = {};
// A provider that answers 401 or 403 is skipped for the rest of the run. A method that no provider
// served after every attempt fails fast from then on, so its callers can fall back at once; one that was
// only rate limited is tried again on the next call, at the wider gap.
const down = new Set<string>();
const unavailable = new Set<string>();
// Extension methods some RPC providers add: only the configured RPC is asked, so a rate limit waits for it. An RPC that
// does not know the method answers -32601, and callers fall back to standard methods.
const EXTENSION = new Set(["getTransactionsForAddress"]);
// The refresh runner (pipeline/run-all.ts) collects which provider served each step.
const usageFile = process.env.POT_RPC_USAGE_FILE;
if (usageFile) process.on("exit", () => writeFileSync(usageFile, JSON.stringify(served)));

/** No provider served the call: rate limits, outages, or a plan that does not allow the method. */
export class RpcUnavailableError extends Error {}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const switchable = (status: number) => status === 429 || status === 401 || status === 403 || status >= 500;

/** JSON-RPC call, cached on disk for ttlMs. Keys never appear in errors or logs. */
export async function rpc<T>(method: string, params: unknown[], ttlMs = 60 * 60 * 1000): Promise<T> {
  const id = createHash("sha1").update(JSON.stringify([method, params])).digest("hex");
  const cacheFile = `${CACHE_DIR}/${id}.json`;
  const cached = readJson<{ at: number; result: T }>(cacheFile);
  if (cached && Date.now() - cached.at < ttlMs) return cached.result;
  if (unavailable.has(method)) throw new RpcUnavailableError(`${method}: no Solana RPC served it earlier in this run`);

  const tried: string[] = [];
  const providers = PROVIDERS.filter((p) => !EXTENSION.has(method) || p.name === "primary");
  for (let attempt = 0; attempt < ATTEMPTS; attempt++) {
    for (const p of providers) {
      if (down.has(p.name)) continue;
      const at = Math.max(Date.now(), nextSlot);
      nextSlot = at + gap;
      if (at > Date.now()) await sleep(at - Date.now());
      calls++;
      const res = await fetch(p.url, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }),
        signal: AbortSignal.timeout(TIMEOUT_MS),
      }).catch((err: Error) => err);
      if (res instanceof Error || switchable(res.status)) {
        const status = res instanceof Error ? "no answer" : `HTTP ${res.status}`;
        tried.push(`${p.name} ${status}`);
        if (!(res instanceof Error) && (res.status === 401 || res.status === 403)) down.add(p.name);
        if (!(res instanceof Error) && res.status === 429) gap = Math.min(gap * 2, MAX_GAP_MS);
        continue;
      }
      if (!res.ok) throw new Error(`${p.name} ${method}: HTTP ${res.status}`);
      const body = (await res.json()) as { result?: T; error?: { code: number; message: string } };
      if (body.error) {
        if (EXTENSION.has(method) && (body.error.code === -32601 || /not (found|supported|available)/i.test(body.error.message))) {
          unavailable.add(method);
          throw new RpcUnavailableError(`${method}: not served by the configured RPC`);
        }
        throw new Error(`${p.name} ${method}: ${body.error.code} ${body.error.message}`);
      }
      served[p.name] = (served[p.name] ?? 0) + 1;
      gap = Math.max(MIN_GAP_MS, gap * 0.9);
      writeJson(cacheFile, { at: Date.now(), result: body.result });
      return body.result as T;
    }
    if (providers.every((p) => down.has(p.name))) break;
    if (attempt < ATTEMPTS - 1) await sleep(1500 * 2 ** attempt);
  }
  if (!tried.length || !tried.every((t) => t.endsWith("HTTP 429"))) unavailable.add(method);
  throw new RpcUnavailableError(`${method}: no Solana RPC answered (${[...new Set(tried)].join(", ")})`);
}

/**
 * getTransaction, parsed. Solana answers -32015 for a transaction newer than the version a call allows, so one of version 1
 * is read again allowing it. Version 0 is asked first and keeps its place in the cache key, so earlier reads stay cached.
 */
export async function getParsedTransaction<T>(signature: string, ttlMs: number, extra: Record<string, unknown> = {}): Promise<T> {
  try {
    return await rpc<T>("getTransaction", [signature, { encoding: "jsonParsed", maxSupportedTransactionVersion: 0, ...extra }], ttlMs);
  } catch (err) {
    if (!/-32015/.test((err as Error).message)) throw err;
    return rpc<T>("getTransaction", [signature, { encoding: "jsonParsed", maxSupportedTransactionVersion: 1, ...extra }], ttlMs);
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

/**
 * Stake accounts whose withdraw authority is `owner` (offset 44 in the stake account layout).
 * When no provider serves getProgramAccounts (the backup's free plan does not), the `known` accounts
 * from the last snapshot are read again instead: balances stay current, new accounts wait for the next full read.
 */
export async function stakeAccountsByWithdrawer(owner: string, known: string[] = []): Promise<StakeInfo[]> {
  try {
    const res = await rpc<{ pubkey: string; account: NonNullable<ParsedAccount> }[]>("getProgramAccounts", [
      STAKE_PROGRAM,
      { encoding: "jsonParsed", commitment: "finalized", filters: [{ dataSize: 200 }, { memcmp: { offset: 44, bytes: owner } }] },
    ]);
    return res.map((r) => parseStake(r.pubkey, r.account)).filter((s): s is StakeInfo => s !== null);
  } catch (err) {
    if (!(err instanceof RpcUnavailableError)) throw err;
    served.known_accounts = (served.known_accounts ?? 0) + 1;
    const { accounts } = await getAccounts(known);
    return accounts
      .map((a, i) => (a ? parseStake(known[i], a) : null))
      .filter((s): s is StakeInfo => s !== null && s.withdrawer === owner);
  }
}
