"use client";

import { useProduction } from "@/lib/block-stats";
import * as f from "@/lib/format";

/** VAL's "Blocks this epoch": blocks a validator made of those it was due to make so far, from getBlockProduction. */
export function BlocksCell({ identity }: { identity: string | null }) {
  const prod = useProduction(identity !== null);
  const p = identity ? prod?.funds[identity] : undefined;
  if (!p) return <span className="text-dim">--</span>;
  const skipped = p.leader_slots - p.produced;
  return (
    <>
      {f.num(p.produced)} of {f.num(p.leader_slots)}
      <div className="text-[12px] text-dim">{skipped ? `${f.num(skipped)} skipped` : "none skipped"}</div>
    </>
  );
}
