import { NextResponse } from "next/server";
import { unstable_cache } from "next/cache";
import { FUND_VALIDATORS } from "@/lib/server/fund-validators";
import { rpc, rpcPost } from "@/lib/server/rpc";

// The leader windows of the funds' validators this epoch. A schedule is fixed for its epoch, so it is read once per
// epoch (the first slot of the epoch is in the cache key): one call for the whole schedule, of which the funds'
// validators are kept. The epoch itself is read at most every 10 minutes.
export const revalidate = 600;

type EpochInfo = { epoch: number; slotIndex: number; slotsInEpoch: number; absoluteSlot: number };
const WINDOW = 4; // a leader makes 4 consecutive slots

const schedule = unstable_cache(
  async (first: number) => {
    const all = await rpc<Record<string, number[]>>("getLeaderSchedule", [first]);
    return Object.fromEntries(
      Object.keys(FUND_VALIDATORS).map((id) => [id, [...new Set((all[id] ?? []).map((s) => s - (s % WINDOW)))].sort((a, b) => a - b)]),
    );
  },
  ["fund-leader-windows"],
  { revalidate: 3 * 86_400 },
);

export async function GET() {
  try {
    const res = await rpcPost(JSON.stringify({ jsonrpc: "2.0", id: 1, method: "getEpochInfo", params: [] }));
    const info = ((await res.json()) as { result?: EpochInfo }).result;
    if (!info) throw new Error("getEpochInfo");
    const first = info.absoluteSlot - info.slotIndex;
    const windows = await schedule(first);
    return NextResponse.json({
      epoch: info.epoch,
      first_slot: first,
      slots_in_epoch: info.slotsInEpoch,
      window: WINDOW,
      // window starts, as slot offsets from the first slot of the epoch
      leaders: Object.fromEntries(Object.entries(FUND_VALIDATORS).map(([id, v]) => [id, { vote: v.vote, name: v.name, windows: windows[id] ?? [] }])),
    });
  } catch {
    return NextResponse.json({ error: "Solana RPC unavailable" }, { status: 502 });
  }
}
