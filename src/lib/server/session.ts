import "server-only";
import { createHmac, createPublicKey, timingSafeEqual, verify } from "node:crypto";
import bs58 from "bs58";
import { cookies } from "next/headers";

// Stateless sessions: a small JSON payload signed with AUTH_SECRET, kept in an httpOnly cookie.

export const SESSION_COOKIE = "pot_session";
export const NONCE_COOKIE = "pot_nonce";
export const SESSION_DAYS = 7;

function secret(): string {
  const s = process.env.AUTH_SECRET?.trim();
  if (s) return s;
  if (process.env.NODE_ENV !== "production") return "local-dev-secret-not-for-production";
  throw new Error("Missing AUTH_SECRET (see .env.example)");
}

const b64url = (b: Buffer | string) => Buffer.from(b).toString("base64url");
const mac = (body: string) => createHmac("sha256", secret()).update(body).digest();

export function seal(payload: Record<string, unknown>): string {
  const body = b64url(JSON.stringify(payload));
  return `${body}.${b64url(mac(body))}`;
}

export function unseal<T extends { exp: number }>(token: string | undefined): T | null {
  if (!token) return null;
  const [body, sig] = token.split(".");
  if (!body || !sig) return null;
  const want = mac(body);
  const got = Buffer.from(sig, "base64url");
  if (got.length !== want.length || !timingSafeEqual(got, want)) return null;
  try {
    const p = JSON.parse(Buffer.from(body, "base64url").toString()) as T;
    return p.exp > Date.now() ? p : null;
  } catch {
    return null;
  }
}

export const cookieOptions = (maxAgeSec: number) => ({
  httpOnly: true,
  sameSite: "lax" as const,
  secure: process.env.NODE_ENV === "production",
  path: "/",
  maxAge: maxAgeSec,
});

/** The signed-in wallet address, or null. */
export async function sessionAddress(): Promise<string | null> {
  const jar = await cookies();
  return unseal<{ a: string; exp: number }>(jar.get(SESSION_COOKIE)?.value)?.a ?? null;
}

/** Ed25519 check of a wallet signature. Solana addresses are raw 32-byte public keys. */
export function verifyWalletSignature(address: string, message: Uint8Array, signature: Uint8Array): boolean {
  try {
    const raw = bs58.decode(address);
    if (raw.length !== 32 || signature.length !== 64) return false;
    const key = createPublicKey({ key: { kty: "OKP", crv: "Ed25519", x: b64url(Buffer.from(raw)) }, format: "jwk" });
    return verify(null, message, key, signature);
  } catch {
    return false;
  }
}
