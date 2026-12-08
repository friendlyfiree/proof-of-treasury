// Reading Solana from the visitor's browser through the site's read-only RPC proxy (/api/rpc).
// Shared by VERIFY LIVE on the receipts and the SOL ETF monitor.

/** Staking rewards and small moves land between daily reads: a live sum within half a percent of the stored one reads as the same. */
export const TOLERANCE = 0.005;
export const SLOTS_PER_EPOCH = 432_000;
export const STAKE_PROGRAM = "Stake11111111111111111111111111111111111111";
export const U64_MAX = BigInt("18446744073709551615");

export const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

export async function rpc<T>(method: string, params: unknown[]): Promise<T> {
  const res = await fetch("/api/rpc", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }) });
  const j = (await res.json()) as { result?: T; error?: { message: string } };
  if (!j.result) throw Object.assign(new Error(j.error?.message ?? `RPC ${res.status}`), { status: res.status });
  return j.result;
}

/** u64 little-endian values from a base64 account slice. */
export function u64s(b64: string, count: number): bigint[] {
  const bytes = Uint8Array.from(atob(b64), (ch) => ch.charCodeAt(0));
  const view = new DataView(bytes.buffer);
  return Array.from({ length: count }, (_, i) => (bytes.length >= (i + 1) * 8 ? view.getBigUint64(i * 8, true) : BigInt(0)));
}
