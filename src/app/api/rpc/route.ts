import { NextResponse } from "next/server";
import { rpcPost, rpcSource } from "@/lib/server/rpc";

export const dynamic = "force-dynamic";

// Only what the receipt's live check and the block tape read; everything else is refused.
const ALLOWED = new Set(["getSlot", "getMultipleAccounts", "getBlocks"]);
const MAX_BLOCK_RANGE = 1_000; // slots one getBlocks call may span
const MAX_BODY = 16 * 1024;
const MAX_ACCOUNTS = 100;
const TIMEOUT_MS = 8000;
// The largest live check reads a few hundred accounts in batches of 25, so this leaves room for several runs a minute.
const LIMIT = 60;
const WINDOW_MS = 60_000;

// Per instance, not shared between instances: enough to stop one visitor from spending the RPC credits.
const hits = new Map<string, { count: number; reset: number }>();

function limited(ip: string): number {
  const now = Date.now();
  if (hits.size > 5000) for (const [k, v] of hits) if (v.reset <= now) hits.delete(k);
  const h = hits.get(ip);
  if (!h || h.reset <= now) {
    hits.set(ip, { count: 1, reset: now + WINDOW_MS });
    return 0;
  }
  h.count++;
  return h.count > LIMIT ? Math.ceil((h.reset - now) / 1000) : 0;
}

function parse(text: string): { method?: string; params?: unknown[] } | null {
  try {
    return JSON.parse(text) as { method?: string; params?: unknown[] } | null;
  } catch {
    return null;
  }
}

const fail = (status: number, code: number, message: string, headers?: HeadersInit) =>
  NextResponse.json({ jsonrpc: "2.0", id: null, error: { code, message } }, { status, headers });

/** Read-only JSON-RPC proxy for VERIFY LIVE, so the RPC key stays on the server. x-rpc says "configured" or "public". */
export async function POST(req: Request) {
  const ip = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || req.headers.get("x-real-ip") || "local";
  const wait = limited(ip);
  if (wait) return fail(429, -32005, "Too many requests from your address", { "retry-after": String(wait) });

  if (Number(req.headers.get("content-length") ?? 0) > MAX_BODY) return fail(413, -32600, "Request too large");
  const text = await req.text().catch(() => "");
  if (text.length > MAX_BODY) return fail(413, -32600, "Request too large");

  const body = parse(text);
  const accounts = body?.method === "getMultipleAccounts" ? body.params?.[0] : null;
  const tooMany = body?.method === "getMultipleAccounts" && !(Array.isArray(accounts) && accounts.length <= MAX_ACCOUNTS);
  const range = body?.method === "getBlocks" ? body.params : null;
  const tooWide =
    body?.method === "getBlocks" &&
    !(Array.isArray(range) && Number.isInteger(range[0]) && Number.isInteger(range[1]) && (range[1] as number) >= (range[0] as number) && (range[1] as number) - (range[0] as number) <= MAX_BLOCK_RANGE);
  if (!body || Array.isArray(body) || !body.method || !ALLOWED.has(body.method) || tooMany || tooWide) return fail(400, -32601, "Method not allowed");

  try {
    const upstream = await rpcPost(JSON.stringify(body), { cache: "no-store" }, TIMEOUT_MS);
    return new NextResponse(await upstream.text(), { status: upstream.status, headers: { "content-type": "application/json", "x-rpc": rpcSource() } });
  } catch {
    return fail(504, -32603, "Solana RPC did not answer in time");
  }
}
