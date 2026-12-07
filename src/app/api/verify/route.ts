import { NextResponse } from "next/server";
import { ATTRIBUTION, verifyEntries } from "@/lib/verify";

/** Every holder the site checks, with the address of its verify feed. */
export function GET() {
  return NextResponse.json(
    {
      note: "What each holder reports next to what the chain shows. Companies and governments under their Coingecko entity id where Coingecko lists them. Coingecko's Public Treasury data covers companies and governments, not ETFs, so ETFs are under the site's id.",
      attribution: ATTRIBUTION,
      holders: verifyEntries().map(({ id, name, kind, ticker, coingecko_id, feed, page }) => ({ id, name, kind, ticker, coingecko_id, feed, page })),
    },
    { headers: { "cache-control": "public, max-age=3600, s-maxage=3600" } },
  );
}
