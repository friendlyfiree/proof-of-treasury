"use client";

import { usePathname } from "next/navigation";
import { useNow } from "@/lib/clock";
import type { Source } from "@/lib/data";
import { agoText, utcTime } from "./ago";

// Two refreshes a day, so a single failed run never gets this far.
const STALE_MS = 30 * 3_600_000;

// The sources each page shows, by path.
const PAGES: [RegExp, string[]][] = [
  [/^\/$/, ["onchain", "etf", "treasury", "mnav", "purchases", "btc", "evm", "transfers", "validators"]],
  [/^\/etfs/, ["etf", "etp", "onchain", "btc", "evm", "validators", "market"]],
  [/^\/treasuries/, ["treasury", "mnav", "purchases", "onchain", "btc", "evm"]],
  [/^\/staking/, ["validators", "onchain", "flows"]],
  [/^\/entity\//, ["onchain", "etf", "treasury", "purchases", "btc", "evm", "flows", "transfers"]],
  [/^\/receipt\//, ["onchain", "btc", "evm"]],
];

const list = (a: string[]) => (a.length < 3 ? a.join(" and ") : `${a.slice(0, -1).join(", ")} and ${a[a.length - 1]}`);

/** One line under the header when the data, or a source this page shows, has had no good run for 30 h. */
export function StaleNotice({ sources }: { sources: Source[] }) {
  const now = useNow();
  const path = usePathname();
  if (now === null) return null;
  const known = sources.flatMap((s) => (s.at ? [{ ...s, t: Date.parse(s.at) }] : []));
  if (!known.length) return null;

  const newest = Math.max(...known.map((s) => s.t));
  let names = ["all data"];
  let since = newest;
  if (now - newest <= STALE_MS) {
    const keys = PAGES.find(([re]) => re.test(path))?.[1] ?? [];
    const stale = known.filter((s) => keys.includes(s.key) && now - s.t > STALE_MS);
    if (!stale.length) return null;
    names = stale.map((s) => s.label);
    since = Math.min(...stale.map((s) => s.t));
  }
  return (
    <p role="status" className="border-b border-border bg-accent-soft px-3 py-1.5 text-[12px] uppercase tracking-wider text-accent sm:px-4">
      Not refreshed for over 30 h: {list(names)}, last good run {utcTime(since)} ({agoText(since, now)})
    </p>
  );
}
