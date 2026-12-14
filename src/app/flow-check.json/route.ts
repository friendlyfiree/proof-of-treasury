import { NextResponse } from "next/server";
import { read } from "@/lib/data";

export const dynamic = "force-static";

/** The flow check results of this build, the same file the ETF page reads (data/derived/flow-check.json). */
export function GET() {
  return NextResponse.json(read("derived/flow-check.json") ?? { checks: [] });
}
