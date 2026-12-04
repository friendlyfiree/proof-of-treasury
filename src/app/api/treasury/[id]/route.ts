import { NextResponse } from "next/server";
import { purchases } from "@/lib/data";

/** Purchases and sales of one treasury company, from CoinGecko transaction history. */
export async function GET(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  const data = /^[a-z0-9-]{1,80}$/.test(id) ? purchases(id) : null;
  // a company CoinGecko lists no trades for: an empty answer, not an error the browser logs
  if (!data) return NextResponse.json({ attribution: "Data provided by CoinGecko", rows: [], prices: {} }, { headers: { "cache-control": "public, max-age=3600" } });
  return NextResponse.json({ attribution: "Data provided by CoinGecko", ...data }, { headers: { "cache-control": "public, max-age=3600" } });
}
