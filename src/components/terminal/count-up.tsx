"use client";

import { useEffect, useRef, useState } from "react";
import * as f from "@/lib/format";

const FORMAT = {
  sol: (n: number) => f.sol(n),
  usd: (n: number) => f.usd(n, "detailed"),
  usdc: (n: number) => f.usd(n),
  int: (n: number) => Math.round(n).toLocaleString("en-US"),
} as const;

export type CountFormat = keyof typeof FORMAT;

/**
 * A figure that is right on first paint and eases to its new value when it changes,
 * so a live update reads as a change, not a flicker. Honors reduced motion.
 */
export function CountUp({ to, format, ms = 700 }: { to: number; format: CountFormat; ms?: number }) {
  const [n, setN] = useState(to);
  const from = useRef(to);

  useEffect(() => {
    const start = from.current;
    from.current = to;
    if (start === to || window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      setN(to);
      return;
    }
    let raf = 0;
    const t0 = performance.now();
    const tick = (t: number) => {
      const p = Math.min((t - t0) / ms, 1);
      setN(start + (to - start) * (1 - Math.pow(1 - p, 3)));
      if (p < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [to, ms]);

  return (
    <span className="tabular-nums" title={String(to)}>
      {FORMAT[format](n)}
    </span>
  );
}
