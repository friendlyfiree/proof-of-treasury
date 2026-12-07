import { NextResponse } from "next/server";
import { ATTRIBUTION, verifyById } from "@/lib/verify";

/** One company or government, by its Coingecko entity id: what it reports next to what the chain shows. */
export async function GET(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  const e = /^[a-z0-9-]{1,80}$/.test(id) ? verifyById(id) : null;
  const headers = { "cache-control": "public, max-age=3600, s-maxage=3600" };
  // an unknown id: a clear empty answer, not an error the browser logs
  if (!e) return NextResponse.json({ id, found: false, note: "No company or government with this id. /api/verify lists every holder the site checks." }, { headers });
  return NextResponse.json({ found: true, ...e, attribution: ATTRIBUTION }, { headers });
}
