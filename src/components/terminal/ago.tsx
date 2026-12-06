"use client";

import { useNow } from "@/lib/clock";
import { ago } from "@/lib/feed";

const MONTHS = ["JAN", "FEB", "MAR", "APR", "MAY", "JUN", "JUL", "AUG", "SEP", "OCT", "NOV", "DEC"];

/** "3h ago" from the visitor's clock; "now" in the first minute. */
export const agoText = (t: number, now: number) => (now - t < 60_000 ? "now" : `${ago(now - t)} ago`);

/** "5 DEC 18:17 UTC" */
export function utcTime(t: number): string {
  const d = new Date(t);
  return `${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]} ${d.toISOString().slice(11, 16)} UTC`;
}

/** " (3h ago)" once the page runs, nothing before: the age next to an absolute time already shown. */
export function Age({ t }: { t: number }) {
  const now = useNow();
  return now === null ? null : <span className="uppercase">{` (${agoText(t, now)})`}</span>;
}

/**
 * How long ago t was, from the visitor's clock, updated every minute. The server renders the UTC date instead
 * (or `ssr`), so the HTML never carries an age frozen at build time. The full UTC time is in the title.
 */
export function Ago({ t, ssr, className }: { t: number; ssr?: string; className?: string }) {
  const now = useNow();
  const d = new Date(t);
  return (
    <time dateTime={d.toISOString()} title={utcTime(t)} className={className}>
      {now === null ? (ssr ?? `${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]}`) : agoText(t, now)}
    </time>
  );
}
