import { NextResponse } from "next/server";
import { monitorList } from "@/lib/etf-monitor";

export const dynamic = "force-static";

// The SOL ETF monitor's account list, loaded after first paint rather than inlined in the page.
export function GET() {
  return NextResponse.json(monitorList());
}
