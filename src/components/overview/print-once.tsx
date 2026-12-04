"use client";

import { type CSSProperties, type ReactNode, useEffect } from "react";

const STEP_MS = 50;

/**
 * Wraps the home receipt. Its lines print once per browser session: the head script marks the page as
 * printed when this session has seen it (no animation from first paint), and this marks it once the stamp has landed,
 * so coming back to the page in the same session shows the receipt as it is.
 */
export function PrintOnce({ lines, children }: { lines: number; children: ReactNode }) {
  useEffect(() => {
    const done = setTimeout(() => {
      document.documentElement.dataset.printed = "1";
      try {
        sessionStorage.setItem("pot-printed", "1");
      } catch {}
    }, lines * STEP_MS + 900);
    return () => clearTimeout(done);
  }, [lines]);
  return (
    <div className="print-lines relative" style={{ ["--n" as string]: lines, ["--step" as string]: `${STEP_MS}ms` } as CSSProperties}>
      {children}
    </div>
  );
}
