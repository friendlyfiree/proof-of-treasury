import { NextResponse } from "next/server";
import { ATTRIBUTION, verifyEtf } from "@/lib/verify";

/** One ETF or ETP, by the site's id or its ticker: what it reports next to what the chain shows. */
export async function GET(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  const e = /^[a-z0-9.-]{1,80}$/i.test(id) ? verifyEtf(id) : null;
  const headers = { "cache-control": "public, max-age=3600, s-maxage=3600" };
  if (!e) return NextResponse.json({ id, found: false, note: "No ETF with this id or ticker. /api/verify lists every holder the site checks." }, { headers });
  return NextResponse.json({ found: true, ...e, attribution: ATTRIBUTION }, { headers });
}
