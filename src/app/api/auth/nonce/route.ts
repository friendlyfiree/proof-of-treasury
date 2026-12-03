import { randomBytes } from "node:crypto";
import { NextResponse } from "next/server";
import { NONCE_COOKIE, cookieOptions, seal } from "@/lib/server/session";

export const dynamic = "force-dynamic";

/** Fresh nonce for Sign In With Solana, bound to this browser through a signed cookie. */
export async function GET(req: Request) {
  const url = new URL(req.url);
  const nonce = randomBytes(12).toString("hex");
  const res = NextResponse.json({ nonce, issuedAt: new Date().toISOString(), domain: url.host, uri: url.origin });
  res.cookies.set(NONCE_COOKIE, seal({ n: nonce, exp: Date.now() + 10 * 60_000 }), cookieOptions(600));
  return res;
}
