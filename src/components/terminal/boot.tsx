"use client";

import { useEffect, useState } from "react";

export type BootLine = { text: string; value: string };

const STEP = 0.28;
const markBooted = () => {
  document.documentElement.dataset.booted = "1";
};

/**
 * Terminal cold start, once per browser tab. Timing is pure CSS so the page underneath renders and
 * hydrates normally. The layout's head script sets data-booted for returning visitors, which hides it.
 */
export function Boot({ lines }: { lines: BootLine[] }) {
  const [gone, setGone] = useState(false);
  const end = 0.25 + lines.length * STEP + 0.55;

  useEffect(() => {
    if (document.documentElement.dataset.booted) return;
    try {
      sessionStorage.setItem("pot-boot", "1");
    } catch {
      /* private mode: it simply plays again next time */
    }
    const t = setTimeout(markBooted, (end + 0.5) * 1000);
    return () => clearTimeout(t);
  }, [end]);

  if (gone) return null;
  return (
    <div
      className="boot fixed inset-0 z-[100] flex cursor-pointer items-center justify-center bg-background px-4"
      style={{ animation: `boot-out 0.45s ease-in ${end}s forwards` }}
      onClick={() => {
        markBooted();
        setGone(true);
      }}
      aria-hidden="true"
    >
      <div className="w-full max-w-2xl text-[12px] leading-6 sm:text-[13px]">
        <p className="mb-4 flex items-center gap-3" style={{ animation: "boot-line 0.3s ease-out both" }}>
          <span className="bg-accent px-2 text-[12px] font-semibold tracking-wider text-accent-foreground">POT</span>
          <span className="tracking-[0.2em] text-foreground">PROOF OF TREASURY TERMINAL</span>
        </p>
        {lines.map((l, i) => (
          <p key={l.text} className="flex gap-2 text-muted-foreground" style={{ animation: `boot-line 0.25s ease-out ${0.25 + i * STEP}s both` }}>
            <span className="text-accent">&gt;</span>
            <span className="shrink-0">{l.text}</span>
            <span className="min-w-4 flex-1 overflow-hidden whitespace-nowrap text-dim">{".".repeat(80)}</span>
            <span className="shrink-0 text-foreground tabular-nums">{l.value}</span>
          </p>
        ))}
        <p className="caret mt-4 tracking-[0.2em] text-positive" style={{ animation: `boot-line 0.25s ease-out ${0.25 + lines.length * STEP}s both` }}>
          READY
        </p>
      </div>
      <p className="absolute bottom-6 text-[12px] tracking-[0.2em] text-dim">CLICK TO SKIP</p>
    </div>
  );
}
