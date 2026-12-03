import { NextResponse } from "next/server";
import { rpcUrl } from "@/lib/server/rpc";

export const dynamic = "force-dynamic";

// Only what the wallet flow needs; everything else is refused.
const ALLOWED = new Set([
  "getBalance",
  "getLatestBlockhash",
  "getBlockHeight",
  "getSlot",
  "getAccountInfo",
  "getTokenAccountsByOwner",
  "getParsedTokenAccountsByOwner",
  "getTokenAccountBalance",
  "getMinimumBalanceForRentExemption",
  "getFeeForMessage",
  "getSignatureStatuses",
  "simulateTransaction",
  "sendTransaction",
  "isBlockhashValid",
  "getEpochInfo",
  "getMultipleAccounts", // the receipt's live check, at most 100 accounts a call
]);

/** JSON-RPC proxy for the browser wallet connection. */
export async function POST(req: Request) {
  const body = (await req.json().catch(() => null)) as { method?: string; params?: unknown[] } | null;
  const tooMany = body?.method === "getMultipleAccounts" && !(Array.isArray(body.params?.[0]) && (body.params[0] as unknown[]).length <= 100);
  if (!body || Array.isArray(body) || !body.method || !ALLOWED.has(body.method) || tooMany) {
    return NextResponse.json({ jsonrpc: "2.0", id: null, error: { code: -32601, message: "Method not allowed" } }, { status: 400 });
  }
  const upstream = await fetch(rpcUrl(), { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body), cache: "no-store" });
  return new NextResponse(await upstream.text(), { status: upstream.status, headers: { "content-type": "application/json" } });
}
