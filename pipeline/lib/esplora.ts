// Bitcoin through the public Esplora API: mempool.space, with blockstream.info as fallback.
const APIS = ["https://mempool.space/api", "https://blockstream.info/api"];
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/**
 * GET from the first Esplora host that answers. A host that cannot be reached is skipped for the rest of
 * the run; when a host rate limits, the next request goes to the other one after a pause.
 */
let host = 0;
export async function esplora<T>(path: string): Promise<T> {
  for (let attempt = 0; ; attempt++) {
    const res = await fetch(`${APIS[host]}${path}`, { headers: { "user-agent": "proof-of-treasury" }, signal: AbortSignal.timeout(15_000) }).catch((err: Error) => err);
    if (!(res instanceof Error) && res.ok) return (path.endsWith("/height") ? Number(await res.text()) : await res.json()) as T;
    const status = res instanceof Error ? 0 : res.status;
    if (status === 0 && host < APIS.length - 1) {
      host++; // unreachable: switch for good
      continue;
    }
    if (attempt >= 6 || (status !== 0 && status !== 429 && status < 500)) throw new Error(res instanceof Error ? res.message : `HTTP ${status} for ${path}`);
    if (status === 429) host = (host + 1) % APIS.length;
    await sleep(3000 * (attempt + 1));
  }
}
