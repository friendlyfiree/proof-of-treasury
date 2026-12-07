import { NextResponse } from "next/server";
import { TREASURY_COINS as COINS } from "@/lib/mnav";
import { cgRequest } from "@/lib/server/coingecko";

// Live prices for the mNAV Lab, cached for a minute so the Coingecko API sees at most one call per minute.
export const revalidate = 60;

export async function GET() {
  const { url, headers } = cgRequest(`/simple/price?ids=${COINS.join(",")}&vs_currencies=usd&include_24hr_change=true`);
  const res = await fetch(url, { headers, next: { revalidate: 60 } }).catch(() => null);
  if (!res?.ok) return NextResponse.json({ error: "Coingecko API unavailable" }, { status: 502 });
  const body = (await res.json()) as Record<string, { usd: number; usd_24h_change?: number }>;
  const prices = Object.fromEntries(COINS.map((c) => [c, { usd: body[c]?.usd ?? null, change_24h: body[c]?.usd_24h_change ?? null }]));
  return NextResponse.json({ attribution: "Powered by Coingecko API, https://www.coingecko.com/en/api", at: new Date().toISOString(), prices });
}
