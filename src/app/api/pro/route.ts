import { NextResponse } from "next/server";
import { proStatus } from "@/lib/server/pro";
import { sessionAddress } from "@/lib/server/session";

export const dynamic = "force-dynamic";

/** Pro status of the signed-in wallet, read from Solana. `?fresh=1` skips the one-minute cache. */
export async function GET(req: Request) {
  const address = await sessionAddress();
  if (!address) return NextResponse.json({ error: "Sign in first" }, { status: 401 });
  try {
    const fresh = new URL(req.url).searchParams.get("fresh") === "1";
    return NextResponse.json(await proStatus(address, fresh));
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message }, { status: 502 });
  }
}
