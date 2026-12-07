import { NextResponse } from "next/server";
import mnav from "../../../../data/coingecko/mnav.json";
import { TREASURY_COINS as COINS } from "@/lib/mnav";
import { cgRequest, hasCgKey } from "@/lib/server/coingecko";
import { CG_TEXT, CG_URL } from "@/components/cg";

// Coingecko prices for the headline, the ticker and the mNAV Lab, cached for a minute so the Coingecko API sees
// at most one call per minute. Without a key, or when the call fails, the prices the data was built with,
// with their time and stored: true.
export const revalidate = 60;

type Price = { usd: number | null; change_24h: number | null };
const attribution = `${CG_TEXT}, ${CG_URL}`;

function stored() {
  const saved = (mnav as unknown as { fetched_at: string; prices: Record<string, Price> }).prices;
  const prices = Object.fromEntries(COINS.map((c) => [c, { usd: saved[c]?.usd ?? null, change_24h: saved[c]?.change_24h ?? null }]));
  return NextResponse.json({ attribution, at: mnav.fetched_at, stored: true, prices });
}

export async function GET() {
  if (!hasCgKey()) return stored();
  const { url, headers } = cgRequest(`/simple/price?ids=${COINS.join(",")}&vs_currencies=usd&include_24hr_change=true`);
  const res = await fetch(url, { headers, next: { revalidate: 60 } }).catch(() => null);
  if (!res?.ok) return stored();
  const body = (await res.json()) as Record<string, { usd: number; usd_24h_change?: number }>;
  const prices = Object.fromEntries(COINS.map((c) => [c, { usd: body[c]?.usd ?? null, change_24h: body[c]?.usd_24h_change ?? null }]));
  return NextResponse.json({ attribution, at: new Date().toISOString(), stored: false, prices });
}
