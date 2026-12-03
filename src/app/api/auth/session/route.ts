import { NextResponse } from "next/server";
import { sessionAddress } from "@/lib/server/session";

export const dynamic = "force-dynamic";

export async function GET() {
  return NextResponse.json({ address: await sessionAddress() });
}
