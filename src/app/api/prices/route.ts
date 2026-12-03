import { NextResponse } from "next/server";

// Live prices for the mNAV Lab, cached for a minute so the CoinGecko API sees at most one call per minute.
export const revalidate = 60;

const COINS = ["bitcoin", "ethereum", "solana", "avalanche-2"];

function source(): { url: string; headers: Record<string, string> } {
  const key = process.env.COINGECKO_API_KEY?.trim();
  const pro = process.env.COINGECKO_API_PLAN?.trim() === "pro";
  const base = pro && key ? "https://pro-api.coingecko.com/api/v3" : "https://api.coingecko.com/api/v3";
  const headers: Record<string, string> = { accept: "application/json" };
  if (key) headers[pro ? "x-cg-pro-api-key" : "x-cg-demo-api-key"] = key;
  return { url: `${base}/simple/price?ids=${COINS.join(",")}&vs_currencies=usd&include_24hr_change=true`, headers };
}

export async function GET() {
  const { url, headers } = source();
  const res = await fetch(url, { headers, next: { revalidate: 60 } }).catch(() => null);
  if (!res?.ok) return NextResponse.json({ error: "CoinGecko API unavailable" }, { status: 502 });
  const body = (await res.json()) as Record<string, { usd: number; usd_24h_change?: number }>;
  const prices = Object.fromEntries(COINS.map((c) => [c, { usd: body[c]?.usd ?? null, change_24h: body[c]?.usd_24h_change ?? null }]));
  return NextResponse.json({ attribution: "Data provided by CoinGecko", at: new Date().toISOString(), prices });
}
