"use client";

import { useNow } from "@/lib/clock";

/** An issuer figure is old once 3 US business days have passed without a newer one. */
export const OLD_AFTER = 3;
const HOLIDAYS = new Set(["12-25", "01-01"]);
const DAY = 86_400_000;

/** Today in New York, as YYYY-MM-DD. */
const usDay = (t: number) => new Intl.DateTimeFormat("en-CA", { timeZone: "America/New_York" }).format(t);

/** US business days after the as-of day, up to and including today: weekdays without 25 Dec and 1 Jan. */
export function businessDays(asOf: string, today: string): number {
  let n = 0;
  for (let t = Date.parse(asOf.slice(0, 10)) + DAY; t <= Date.parse(today); t += DAY) {
    const d = new Date(t);
    if (d.getUTCDay() % 6 !== 0 && !HOLIDAYS.has(d.toISOString().slice(5, 10))) n++;
  }
  return n;
}

/**
 * The age of an issuer figure in US business days, from the visitor's clock (the build time until the page runs,
 * so the HTML matches). `long` reads ", 4 US business days old"; otherwise an OLD tag shows once it is old.
 */
export function DisclosureAge({ asOf, builtAt, long }: { asOf: string; builtAt: number; long?: boolean }) {
  const now = useNow() ?? builtAt;
  const n = businessDays(asOf, usDay(now));
  const old = n > OLD_AFTER;
  const words = `${n} US business ${n === 1 ? "day" : "days"}`;
  if (long) return <span className={old ? "text-accent" : undefined}>{`, ${words} old`}</span>;
  if (!old) return null;
  return (
    <span title={`Not updated for ${words}`} className="ml-1.5 border border-accent/40 px-1 text-[12px] font-semibold tracking-wider text-accent">
      OLD
    </span>
  );
}
