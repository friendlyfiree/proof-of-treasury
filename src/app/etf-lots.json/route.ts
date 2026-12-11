import { NextResponse } from "next/server";
import { fundLots } from "@/lib/fund-lots";

export const dynamic = "force-static";

// Each SOL ETF's arrival lots for the entry price chart, loaded when a fund is picked rather than inlined in the page.
export function GET() {
  return NextResponse.json(fundLots());
}
