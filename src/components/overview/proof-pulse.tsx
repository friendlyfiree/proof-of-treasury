"use client";

import { useEffect } from "react";

/** Marks map tiles of holders that moved coins in the last 24 hours, and flashes a tile when the live feed sees a new transfer. */
export function ProofPulse({ recent }: { recent: { id: string; time: number; type: "IN" | "OUT" }[] }) {
  useEffect(() => {
    const tiles = (id: string) => document.querySelectorAll<HTMLElement>(`[data-holder="${CSS.escape(id)}"]`);
    const day = Date.now() - 86_400_000;
    for (const r of [...recent].sort((a, b) => a.time - b.time)) if (r.time > day) tiles(r.id).forEach((el) => el.setAttribute("data-moved", r.type));
    const onTransfer = (e: Event) => {
      const { id, type, time } = (e as CustomEvent<{ id: string; type: "IN" | "OUT"; time?: number }>).detail;
      tiles(id).forEach((el) => {
        el.classList.remove("pm-in", "pm-out");
        void el.offsetWidth; // restart the animation
        el.classList.add(type === "OUT" ? "pm-out" : "pm-in");
        if (!time || time > Date.now() - 86_400_000) el.setAttribute("data-moved", type); // a replayed move older than a day only flashes
      });
    };
    window.addEventListener("pot:transfer", onTransfer);
    return () => window.removeEventListener("pot:transfer", onTransfer);
  }, [recent]);
  return null;
}
