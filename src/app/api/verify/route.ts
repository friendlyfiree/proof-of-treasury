import { NextResponse } from "next/server";
import { verifyEntries } from "@/lib/verify";

/** Every holder the site checks, with the address of its verify feed. */
export function GET() {
  return NextResponse.json(
    {
      note: "What each holder reports next to what the chain shows. Companies and governments under their CoinGecko entity id where CoinGecko lists them, ETFs under the site's id, as CoinGecko has no ETF ids.",
      holders: verifyEntries().map(({ id, name, kind, ticker, coingecko_id, feed, page }) => ({ id, name, kind, ticker, coingecko_id, feed, page })),
    },
    { headers: { "cache-control": "public, max-age=3600, s-maxage=3600" } },
  );
}
