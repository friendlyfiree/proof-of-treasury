"use client";

import { useEffect, useRef, useState } from "react";
import * as f from "@/lib/format";

const FORMAT = {
  sol: (n: number) => f.sol(n),
  usd: (n: number) => f.usd(n, "detailed"),
  int: (n: number) => Math.round(n).toLocaleString("en-US"),
} as const;

/** Counts up to the real value once, right as the boot sequence fades out. */
export function CountUp({ to, format, ms = 1100 }: { to: number; format: keyof typeof FORMAT; ms?: number }) {
  const [n, setN] = useState(to);
  const started = useRef(false);

  useEffect(() => {
    if (started.current) return;
    started.current = true;
    // only animate behind the boot sequence, so returning visitors never see a flicker
    if (document.documentElement.dataset.booted || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const delay = 2600;
    let raf = 0;
    setN(0);
    const timer = setTimeout(() => {
      const t0 = performance.now();
      const tick = (t: number) => {
        const p = Math.min((t - t0) / ms, 1);
        setN(to * (1 - Math.pow(1 - p, 3)));
        if (p < 1) raf = requestAnimationFrame(tick);
      };
      raf = requestAnimationFrame(tick);
    }, delay);
    return () => {
      clearTimeout(timer);
      cancelAnimationFrame(raf);
    };
  }, [to, ms]);

  return (
    <span className="tabular-nums" title={String(to)}>
      {FORMAT[format](n)}
    </span>
  );
}
