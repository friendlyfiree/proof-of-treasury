import { NextResponse } from "next/server";
import { FUND_VALIDATORS } from "@/lib/server/fund-validators";
import { rpcPost } from "@/lib/server/rpc";

// Blocks the funds' validators were due to make this epoch so far and how many they made (getBlockProduction),
// with the whole network's for comparison. Read at most once a minute however many people watch.
export const revalidate = 60;

type Production = { context: { slot: number }; value: { byIdentity: Record<string, [number, number]>; range: { firstSlot: number; lastSlot: number } } };

export async function GET() {
  const res = await rpcPost(JSON.stringify({ jsonrpc: "2.0", id: 1, method: "getBlockProduction", params: [] })).catch(() => null);
  const result = res?.ok ? ((await res.json()) as { result?: Production }).result : undefined;
  if (!result) return NextResponse.json({ error: "Solana RPC unavailable" }, { status: 502 });
  let leader = 0;
  let produced = 0;
  for (const [due, made] of Object.values(result.value.byIdentity)) {
    leader += due;
    produced += made;
  }
  const funds = Object.fromEntries(
    Object.keys(FUND_VALIDATORS).map((id) => {
      const [due, made] = result.value.byIdentity[id] ?? [0, 0];
      return [id, { leader_slots: due, produced: made }];
    }),
  );
  return NextResponse.json({
    slot: result.context.slot,
    first_slot: result.value.range.firstSlot,
    last_slot: result.value.range.lastSlot,
    network: { leader_slots: leader, produced },
    funds,
  });
}
