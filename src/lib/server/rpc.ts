import "server-only";

// Solana RPC from the server only, so keys never reach the browser. Tried in order: SOLANA_RPC_URL (or the older
// key-only setting), the backup when SOLANA_RPC_BACKUP_URL is set, then the public mainnet endpoint, which is also all
// a judge running locally without keys gets. The next one is tried only on 429, 5xx, 401, 403 or no answer.
const PUBLIC_RPC = "https://api.mainnet-beta.solana.com";

function configured(): string[] {
  const url = process.env.SOLANA_RPC_URL?.trim();
  const key = process.env.HELIUS_API_KEY?.trim();
  const backup = process.env.SOLANA_RPC_BACKUP_URL?.trim();
  return [url || (key ? `https://mainnet.helius-rpc.com/?api-key=${key}` : ""), backup ?? ""].filter(Boolean);
}

export function rpcUrls(): string[] {
  return [...configured(), PUBLIC_RPC];
}

/** "configured" when a Solana RPC URL is set, "public" otherwise. Sent as the x-rpc header; never the URL. */
export const rpcSource = (): "configured" | "public" => (configured().length ? "configured" : "public");

const switchable = (status: number) => status === 429 || status === 401 || status === 403 || status >= 500;

/** POSTs a JSON-RPC body to the first provider that answers. Throws only when none answers at all. */
export async function rpcPost(body: string, init: RequestInit = {}, timeoutMs = 8000): Promise<Response> {
  let last: Response | undefined;
  for (const url of rpcUrls()) {
    const res = await fetch(url, { ...init, method: "POST", headers: { "content-type": "application/json" }, body, signal: AbortSignal.timeout(timeoutMs) }).catch(() => null);
    if (res && !switchable(res.status)) return res;
    if (res) {
      last?.body?.cancel().catch(() => {}); // release the connection of an answer that is not used
      last = res;
    }
  }
  if (last) return last;
  throw new Error("No Solana RPC answered");
}

export async function rpc<T>(method: string, params: unknown[]): Promise<T> {
  const res = await rpcPost(JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }), { cache: "no-store" });
  const json = (await res.json()) as { result?: T; error?: { message: string } };
  if (json.error || json.result === undefined) throw new Error(`${method}: ${json.error?.message ?? res.status}`);
  return json.result;
}
