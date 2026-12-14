// The test of the addresses that runs every day: each US fund's reported dollar flow, turned into SOL at Coingecko's
// price of the 4 pm New York close, is looked for among the fund's own transfers up to the third business day after it.
// Pure functions, so tests/analytics.test.mjs can run them on fixed inputs.

import { BUSINESS_DAYS, SETTLE_MS, finalAt, windowEnd } from "../../src/lib/flow-window.ts";

export { BUSINESS_DAYS, SETTLE_MS, finalAt, windowEnd };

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
  /** end of the window in ms: transfers after it do not count */
  window_end?: number;
  /** when the result is fixed, in ms: two days after the window, so a transfer that reached our data late still counts */
  final_at?: number;
};

export const TOLERANCE = 0.02;
export const MIN_FLOW_USD = 100_000;
const MAX_LEGS = 3;
/** Transfers in one direction that follow each other within this gap are one batch: a custodian settles a basket as several stake accounts at once. */
export const BATCH_GAP_MS = 10 * 60_000;
/** The indexes of the set of up to three legs whose sum is closest to `target`; fewer legs win a tie. A leg is one transfer or one batch. */
export function closest(cands: { sol: number; txs?: { tx: string }[] }[], target: number): number[] {
  let best: number[] = [];
  let bestGap = Infinity;
  const n = cands.length;
  const tryIt = (idx: number[]) => {
    // a set that counts one transfer twice, alone and inside its batch, is not a real sum
    const ids = idx.flatMap((i) => (cands[i].txs ?? []).map((t) => t.tx));
    if (new Set(ids).size !== ids.length) return;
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
 * match is not used for another. `previous` results past their final_at are kept as they were.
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
  for (const c of input.previous ?? []) if (c.status !== "waiting" && finalAt(c.day) < input.now) kept.set(`${c.day}:${c.ticker}`, c);
  const used = new Set<string>();
  for (const c of kept.values()) if (c.status === "matched") for (const t of c.txs) used.add(`${c.id}:${t.tx}`);

  const out: Check[] = [];
  for (const day of Object.keys(input.days).sort()) {
    for (const ticker of Object.keys(input.days[day]).sort()) {
      const flow = input.days[day][ticker]?.flow;
      if (flow === null || flow === undefined || Math.abs(flow) < MIN_FLOW_USD) continue;
      const old = kept.get(`${day}:${ticker}`);
      if (old) {
        out.push({ ...old, window_end: old.window_end ?? windowEnd(day), final_at: old.final_at ?? finalAt(day) });
        continue;
      }
      const close = input.closeOn(day);
      if (!close) continue;
      const id = input.idOf[ticker] ?? null;
      const expected = flow / close;
      const base = { day, ticker, id, flow_usd: flow, close_usd: close, expected_sol: expected, addresses_since: id ? input.addressesSince[id] ?? null : null };
      if (!id) {
        out.push({ ...base, txs: [], observed_sol: null, diff: null, status: "not_traced", window_end: windowEnd(day), final_at: finalAt(day) });
        continue;
      }
      const from = input.closeAt ? input.closeAt(day) : Date.parse(`${day}T20:00:00Z`);
      const to = windowEnd(day);
      const dir = flow > 0 ? "IN" : "OUT";
      const single = input.transfers
        .filter((t) => t.id === id && t.type === dir && t.time > from && t.time <= to && !used.has(`${id}:${t.tx}`))
        .map((t) => ({ tx: t.tx, time: t.time, sol: (dir === "IN" ? 1 : -1) * t.amount }))
        .filter((t) => Math.abs(t.sol) >= Math.max(10, 0.01 * Math.abs(expected)))
        .sort((a, b) => a.time - b.time);
      // each transfer is a leg, and so is each run of two or more that follow each other within BATCH_GAP_MS
      const legs = single.map((t) => [t]);
      let run: typeof single = [];
      for (const t of single) {
        if (run.length && t.time - run[run.length - 1].time > BATCH_GAP_MS) {
          if (run.length > 1) legs.push(run);
          run = [];
        }
        run.push(t);
      }
      if (run.length > 1) legs.push(run);
      const cands = legs.map((l) => ({ txs: l, sol: l.reduce((a, t) => a + t.sol, 0) }));
      const pick = closest(cands, expected)
        .flatMap((i) => cands[i].txs)
        .sort((a, b) => a.time - b.time);
      const observed = pick.length ? pick.reduce((a, t) => a + t.sol, 0) : null;
      const diff = observed === null ? null : observed / expected - 1;
      // compared on the SOL amounts, not on the ratio, so a gap of exactly 2% is a match despite rounding
      const ok = observed !== null && Math.abs(observed - expected) <= TOLERANCE * Math.abs(expected) * (1 + 1e-12);
      // a miss stays open until final_at: our transfer data can be a day behind the chain
      const status: Status = ok ? "matched" : finalAt(day) >= input.now ? "waiting" : "no_match";
      if (ok) for (const t of pick) used.add(`${id}:${t.tx}`);
      out.push({ ...base, txs: pick, observed_sol: observed, diff, status, window_end: to, final_at: finalAt(day) });
    }
  }
  return out;
}
