"use client";

import { useSyncExternalStore } from "react";
import * as f from "@/lib/format";
import { useSlot } from "@/lib/slot-stream";

// The header shows the slot on phones, where the command line has its own row, and from the xl breakpoint up.
// Between them the command line needs the room, the slot is hidden and nothing is streamed.
const SHOWN = "(max-width: 47.99rem), (min-width: 80rem)";
const watchShown = (cb: () => void) => {
  const m = window.matchMedia(SHOWN);
  m.addEventListener("change", cb);
  return () => m.removeEventListener("change", cb);
};

/** The header SLOT: the newest slot on mainnet once the page runs, the on-chain snapshot's slot before that. */
export function LiveSlot({ snapshot }: { snapshot: number | null }) {
  const shown = useSyncExternalStore(watchShown, () => window.matchMedia(SHOWN).matches, () => false);
  const live = useSlot(shown);
  const s = live ?? snapshot;
  return (
    <span data-source="ws-slot" className="inline-flex items-center gap-1.5 tabular-nums md:hidden xl:inline-flex" title={live === null ? "Slot of the on-chain snapshot" : "Newest slot on Solana mainnet"}>
      <span className="live-dot size-1.5 bg-positive" aria-hidden="true" />
      SLOT {s === null ? "--" : f.num(s)}
    </span>
  );
}
