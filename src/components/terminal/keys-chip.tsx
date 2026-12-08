"use client";

import { openHelp, useHelpSeen, useKeysOn } from "@/lib/keys";

/** The status bar's key hint and KEYS chip. Both open the HELP screen, which also switches the single keys on or off. */
export function KeysChip() {
  const on = useKeysOn();
  const seen = useHelpSeen();
  return (
    <span className="ml-auto hidden items-center gap-3 md:flex">
      {seen ? (
        <span>F1-F4 SECTIONS · / COMMAND · ? HELP</span>
      ) : (
        <button type="button" onClick={openHelp} className="border border-accent px-1.5 tracking-wider text-accent hover:text-foreground">
          ? FOR KEYS
        </button>
      )}
      <button
        type="button"
        onClick={openHelp}
        title="Every key and command, and the switch for the single keys"
        className={`border px-1.5 tracking-wider ${on ? "border-accent text-accent" : "border-border-strong text-muted-foreground"} hover:text-foreground`}
      >
        KEYS {on ? "ON" : "OFF"}
      </button>
    </span>
  );
}
