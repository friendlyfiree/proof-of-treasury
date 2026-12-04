import { NextResponse } from "next/server";
import { TREASURY_COINS as COINS } from "@/lib/mnav";
import { cgRequest } from "@/lib/server/coingecko";

// Live prices for the mNAV Lab, cached for a minute so the CoinGecko API sees at most one call per minute.
export const revalidate = 60;

export async function GET() {
  const { url, headers } = cgRequest(`/simple/price?ids=${COINS.join(",")}&vs_currencies=usd&include_24hr_change=true`);
  const res = await fetch(url, { headers, next: { revalidate: 60 } }).catch(() => null);
  // without a key or over the rate limit the lab keeps its snapshot prices; answer 200 so the page logs no error
  if (!res?.ok) return NextResponse.json({ live: false, at: null, prices: {} });
  const body = (await res.json()) as Record<string, { usd: number; usd_24h_change?: number }>;
  const prices = Object.fromEntries(COINS.map((c) => [c, { usd: body[c]?.usd ?? null, change_24h: body[c]?.usd_24h_change ?? null }]));
  return NextResponse.json({ live: true, attribution: "Data provided by CoinGecko", at: new Date().toISOString(), prices });
}
