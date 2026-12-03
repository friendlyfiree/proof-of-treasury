import { NextResponse } from "next/server";
import { parseSiws } from "@/lib/siws";
import { NONCE_COOKIE, SESSION_COOKIE, SESSION_DAYS, cookieOptions, seal, unseal, verifyWalletSignature } from "@/lib/server/session";

export const dynamic = "force-dynamic";

const fail = (error: string, status = 400) => NextResponse.json({ error }, { status });

/** Checks a signed SIWS message and starts a session for that wallet. */
export async function POST(req: Request) {
  const body = (await req.json().catch(() => null)) as { address?: string; message?: string; signature?: string } | null;
  if (!body?.address || !body.message || !body.signature) return fail("address, message and signature are required");

  const cookieNonce = unseal<{ n: string; exp: number }>(req.headers.get("cookie")?.match(new RegExp(`${NONCE_COOKIE}=([^;]+)`))?.[1]);
  if (!cookieNonce) return fail("Sign-in request expired, try again", 401);

  const message = Buffer.from(body.message, "base64");
  const signature = Buffer.from(body.signature, "base64");
  const fields = parseSiws(message.toString("utf8"));
  const host = new URL(req.url).host;

  if (!fields) return fail("Not a sign-in message");
  if (fields.domain !== host) return fail("Message was made for another site");
  if (fields.address !== body.address) return fail("Message is for another wallet");
  if (fields.nonce !== cookieNonce.n) return fail("Nonce does not match", 401);
  if (!fields.issuedAt || Math.abs(Date.now() - Date.parse(fields.issuedAt)) > 10 * 60_000) return fail("Message is too old", 401);
  if (!verifyWalletSignature(body.address, message, signature)) return fail("Signature is not valid", 401);

  const res = NextResponse.json({ address: body.address });
  res.cookies.set(SESSION_COOKIE, seal({ a: body.address, exp: Date.now() + SESSION_DAYS * 86_400_000 }), cookieOptions(SESSION_DAYS * 86_400));
  res.cookies.set(NONCE_COOKIE, "", cookieOptions(0));
  return res;
}
