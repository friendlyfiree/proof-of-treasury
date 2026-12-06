"use client";

import { setKeysOn, useKeysOn } from "@/lib/keys";

/** The status bar's key hint, and the switch for the single-key shortcuts (digits, letters and /). */
export function KeysChip() {
  const on = useKeysOn();
  return (
    <span className="ml-auto hidden items-center gap-3 md:flex">
      <span>F1-F4 SECTIONS · / COMMAND · CODE ⏎ PANEL</span>
      <button
        type="button"
        aria-pressed={on}
        onClick={() => setKeysOn(!on)}
        title="Single-key shortcuts: 1 to 4, letters and /. F1 to F4 and Ctrl+K always work."
        className={`border px-1.5 tracking-wider ${on ? "border-accent text-accent" : "border-border-strong text-muted-foreground"} hover:text-foreground`}
      >
        KEYS {on ? "ON" : "OFF"}
      </button>
    </span>
  );
}
