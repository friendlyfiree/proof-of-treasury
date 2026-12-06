import { NextResponse } from "next/server";
import { read, sources } from "@/lib/data";

export const dynamic = "force-static";

// What the deployed site was built from, for the watch on the live site (scripts/check-fresh.mjs): each
// source's last good run, and the record the refresh writes (data/status.json, null in a local copy).
export function GET() {
  return NextResponse.json({ built_at: new Date().toISOString(), sources: sources(), refresh: read<unknown>("status.json") });
}
