import { NextResponse } from "next/server";
import { feedData } from "@/lib/feed-data";

// The whole 30-day feed, written at build time. The home page ships only its newest rows in the HTML
// and loads the rest from here once it has painted.
export const dynamic = "force-static";

export function GET() {
  return NextResponse.json(feedData()?.events ?? []);
}
