import { NextResponse } from "next/server";
import type { FlowCheckFile } from "@/components/etf/flow-check";
import { read } from "@/lib/data";
import { finalAt, windowEnd } from "@/lib/flow-window";

export const dynamic = "force-static";

/**
 * The flow check results of this build, the same file the ETF page reads (data/derived/flow-check.json). A row from a
 * file written before window_end and final_at existed gets them from its day, the rule the pipeline uses.
 */
export function GET() {
  const file = read<FlowCheckFile & { note?: string }>("derived/flow-check.json");
  if (!file) return NextResponse.json({ checks: [] });
  return NextResponse.json({
    ...file,
    checks: file.checks.map((c) => ({ ...c, window_end: c.window_end ?? windowEnd(c.day), final_at: c.final_at ?? finalAt(c.day) })),
  });
}
