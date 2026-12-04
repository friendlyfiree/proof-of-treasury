"use client";

import { useEffect, useState } from "react";
import * as f from "@/lib/format";

const FORMAT = {
  sol: (n: number) => f.sol(n),
  usd: (n: number) => f.usd(n, "detailed"),
  usdc: (n: number) => f.usd(n),
  int: (n: number) => Math.round(n).toLocaleString("en-US"),
} as const;

export type CountFormat = keyof typeof FORMAT;

/**
 * Counts up to the real value. The server renders the final value; with JS on, it stays hidden
 * (data-countup="pending", see globals.css) until the count starts, so there is no flicker.
 * afterBoot waits for the terminal boot sequence when it is playing.
 */
export function CountUp({ to, format, ms = 1200, afterBoot = false }: { to: number; format: CountFormat; ms?: number; afterBoot?: boolean }) {
  const [n, setN] = useState(to);
  const [pending, setPending] = useState(true);

  useEffect(() => {
    // reduced motion, or the script arrived late and the CSS fallback already shows the final value
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches || performance.now() > 1400) {
      setPending(false);
      return;
    }
    const boot = document.querySelector(".boot");
    const booting = afterBoot && !!boot && !document.documentElement.dataset.booted;
    let raf = 0;
    setN(0);
    setPending(false);
    const timer = setTimeout(
      () => {
        const t0 = performance.now();
        const tick = (t: number) => {
          const p = Math.min(Math.max((t - t0) / ms, 0), 1); // a frame can be stamped before t0
          setN(to * (1 - Math.pow(1 - p, 3)));
          if (p < 1) raf = requestAnimationFrame(tick);
        };
        raf = requestAnimationFrame(tick);
      },
      booting ? 2600 : 120,
    );
    return () => {
      clearTimeout(timer);
      cancelAnimationFrame(raf);
    };
  }, [to, ms, afterBoot]);

  return (
    <span className="tabular-nums" data-countup={pending ? "pending" : undefined}>
      {FORMAT[format](n)}
    </span>
  );
}
