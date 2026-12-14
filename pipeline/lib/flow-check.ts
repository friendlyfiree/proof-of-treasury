// The test of the addresses that runs every day: each US fund's reported dollar flow, turned into SOL at Coingecko's
// price of the 4 pm New York close, is looked for among the fund's own transfers up to the third business day after it.
// Pure functions, so tests/analytics.test.mjs can run them on fixed inputs.

export type Transfer = { id: string; type: "IN" | "OUT"; amount: number; time: number; tx: string };
export type Status = "matched" | "no_match" | "waiting" | "not_traced";
export type Check = {
  day: string;
  ticker: string;
  id: string | null;
  flow_usd: number;
  close_usd: number;
  expected_sol: number;
  /** the transfers that make up the match, or the closest set when there is no match */
  txs: { tx: string; time: number; sol: number }[];
  observed_sol: number | null;
  /** observed against expected, as a fraction: 0.005 is 0.5% */
  diff: number | null;
  /** the day the last of the fund's current addresses entered the registry */
  addresses_since: string | null;
  status: Status;
  /** end of the window in ms; a result is final after it */
  window_end?: number;
};

export const TOLERANCE = 0.02;
export const BUSINESS_DAYS = 3;
export const MIN_FLOW_USD = 100_000;
const MAX_LEGS = 3;
const DAY = 86_400_000;

/** End of the window, in ms: the end of the UTC day that is `n` business days after `day` (weekends skipped). */
export function windowEnd(day: string, n = BUSINESS_DAYS): number {
  let t = Date.parse(`${day}T00:00:00Z`);
  let left = n;
  while (left > 0) {
    t += DAY;
    const wd = new Date(t).getUTCDay();
    if (wd !== 0 && wd !== 6) left--;
  }
  return t + DAY - 1;
}

/** The indexes of the set of up to three transfers whose sum is closest to `target`; fewer transfers win a tie. */
export function closest(cands: { sol: number }[], target: number): number[] {
  let best: number[] = [];
  let bestGap = Infinity;
  const n = cands.length;
  const tryIt = (idx: number[]) => {
    const gap = Math.abs(idx.reduce((a, i) => a + cands[i].sol, 0) - target);
    if (gap < bestGap - 1e-9 || (Math.abs(gap - bestGap) <= 1e-9 && idx.length < best.length)) {
      bestGap = gap;
      best = idx;
    }
  };
  for (let a = 0; a < n; a++) {
    tryIt([a]);
    for (let b = a + 1; b < n && MAX_LEGS >= 2; b++) {
      tryIt([a, b]);
      for (let c = b + 1; c < n && MAX_LEGS >= 3; c++) tryIt([a, b, c]);
    }
  }
  return best;
}

/**
 * Checks every reported flow of at least MIN_FLOW_USD. Days are taken oldest first, and a transfer that made up one
 * match is not used for another. `previous` results whose window had closed are kept as they were.
 */
export function checkFlows(input: {
  days: Record<string, Record<string, { flow: number | null }>>;
  /** our holder id for each US ticker that we trace */
  idOf: Record<string, string>;
  addressesSince: Record<string, string>;
  closeOn: (day: string) => number | null;
  /** the 4 pm New York close of `day`, in ms; the transfer window opens there */
  closeAt?: (day: string) => number;
  transfers: Transfer[];
  now: number;
  previous?: Check[];
}): Check[] {
  const kept = new Map<string, Check>();
  for (const c of input.previous ?? []) if (c.status !== "waiting" && windowEnd(c.day) < input.now) kept.set(`${c.day}:${c.ticker}`, c);
  const used = new Set<string>();
  for (const c of kept.values()) if (c.status === "matched") for (const t of c.txs) used.add(`${c.id}:${t.tx}`);

  const out: Check[] = [];
  for (const day of Object.keys(input.days).sort()) {
    for (const ticker of Object.keys(input.days[day]).sort()) {
      const flow = input.days[day][ticker]?.flow;
      if (flow === null || flow === undefined || Math.abs(flow) < MIN_FLOW_USD) continue;
      const old = kept.get(`${day}:${ticker}`);
      if (old) {
        out.push({ ...old, window_end: old.window_end ?? windowEnd(day) });
        continue;
      }
      const close = input.closeOn(day);
      if (!close) continue;
      const id = input.idOf[ticker] ?? null;
      const expected = flow / close;
      const base = { day, ticker, id, flow_usd: flow, close_usd: close, expected_sol: expected, addresses_since: id ? input.addressesSince[id] ?? null : null };
      if (!id) {
        out.push({ ...base, txs: [], observed_sol: null, diff: null, status: "not_traced", window_end: windowEnd(day) });
        continue;
      }
      const from = input.closeAt ? input.closeAt(day) : Date.parse(`${day}T20:00:00Z`);
      const to = windowEnd(day);
      const dir = flow > 0 ? "IN" : "OUT";
      const cands = input.transfers
        .filter((t) => t.id === id && t.type === dir && t.time > from && t.time <= to && !used.has(`${id}:${t.tx}`))
        .map((t) => ({ tx: t.tx, time: t.time, sol: (dir === "IN" ? 1 : -1) * t.amount }))
        .filter((t) => Math.abs(t.sol) >= Math.max(10, 0.01 * Math.abs(expected)))
        .sort((a, b) => a.time - b.time);
      const pick = closest(cands, expected).map((i) => cands[i]);
      const observed = pick.length ? pick.reduce((a, t) => a + t.sol, 0) : null;
      const diff = observed === null ? null : observed / expected - 1;
      const ok = diff !== null && Math.abs(diff) <= TOLERANCE;
      const status: Status = ok ? "matched" : to >= input.now ? "waiting" : "no_match";
      if (ok) for (const t of pick) used.add(`${id}:${t.tx}`);
      out.push({ ...base, txs: pick, observed_sol: observed, diff, status, window_end: to });
    }
  }
  return out;
}
