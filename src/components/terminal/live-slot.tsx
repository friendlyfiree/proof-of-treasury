"use client";

import { useSyncExternalStore } from "react";
import * as f from "@/lib/format";
import { useSlot } from "@/lib/slot-stream";

// The header shows the slot from the xl breakpoint up; below it nothing is streamed.
const XL = "(min-width: 80rem)";
const watchXl = (cb: () => void) => {
  const m = window.matchMedia(XL);
  m.addEventListener("change", cb);
  return () => m.removeEventListener("change", cb);
};

/** The header SLOT: the newest slot on mainnet once the page runs, the on-chain snapshot's slot before that. */
export function LiveSlot({ snapshot }: { snapshot: number | null }) {
  const wide = useSyncExternalStore(watchXl, () => window.matchMedia(XL).matches, () => false);
  const live = useSlot(wide);
  const s = live ?? snapshot;
  return (
    <span data-source="ws-slot" className="hidden tabular-nums xl:inline" title={live === null ? "Slot of the on-chain snapshot" : "Newest slot on Solana mainnet"}>
      SLOT {s === null ? "--" : f.num(s)}
    </span>
  );
}
