// The window of the flow check, shared by pipeline/lib/flow-check.ts and the ETF page so both close a result on the same day.

export const BUSINESS_DAYS = 3;
/** Two more days after the window before a result is fixed: a transfer can reach our data a day after it happened. */
export const SETTLE_MS = 2 * 86_400_000;
/** US market holidays that fall in the check's period: 25 December and 1 January. */
const HOLIDAYS = new Set(["12-25", "01-01"]);
const DAY = 86_400_000;

/** End of the window, in ms: the end of the UTC day that is `n` US business days after `day` (weekends, 25 Dec and 1 Jan skipped). */
export function windowEnd(day: string, n = BUSINESS_DAYS): number {
  let t = Date.parse(`${day}T00:00:00Z`);
  let left = n;
  while (left > 0) {
    t += DAY;
    const d = new Date(t);
    const wd = d.getUTCDay();
    if (wd !== 0 && wd !== 6 && !HOLIDAYS.has(d.toISOString().slice(5, 10))) left--;
  }
  return t + DAY - 1;
}

/** When a result becomes final: the window's end plus SETTLE_MS. */
export function finalAt(day: string): number {
  return windowEnd(day) + SETTLE_MS;
}
