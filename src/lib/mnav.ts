// mNAV scenario math. Pure functions, used by the mNAV Lab in the browser.
//
// mNAV = market cap / value of the crypto held (NAV). CoinGecko gives mNAV and the holdings, so the
// implied market cap is mNAV x NAV at CoinGecko's prices. In a scenario, each coin moves by its own
// shock, the share price moves by beta x the shock of the company's main coin, and holdings in other
// coins keep their value.

import type { MnavCompany } from "./data";

export const COINS = ["bitcoin", "ethereum", "solana", "avalanche-2"] as const;
export type Coin = (typeof COINS)[number];
export const TICKER: Record<string, string> = { bitcoin: "BTC", ethereum: "ETH", solana: "SOL", "avalanche-2": "AVAX" };
export const coinLabel = (c: string) => TICKER[c] ?? c.split("-")[0].toUpperCase();

export type Prices = Record<string, number | null>;
export type Scenario = { shocks: Record<string, number>; beta: number };

export type Result = {
  main: string;
  mainAmount: number;
  navNow: number;
  nav: number;
  cost: number | null;
  pnl: number | null;
  pnlPct: number | null;
  mnavNow: number | null;
  mnav: number | null;
  /** price of the main coin where the holdings are worth their cost */
  breakEven: number | null;
  /** price of the main coin where mNAV reaches 1, share price unchanged */
  mnavOneAt: number | null;
};

const tracked = (coin: string) => (COINS as readonly string[]).includes(coin);

/** Value of each holding at the given prices; untracked coins keep CoinGecko's value. */
function values(c: MnavCompany, prices: Prices, shocks: Record<string, number> = {}) {
  return c.holdings.map((h) => {
    const p = prices[h.coin];
    if (!tracked(h.coin) || p === null || p === undefined) return h.value_usd ?? 0;
    return h.amount * p * (1 + (shocks[h.coin] ?? 0) / 100);
  });
}

export function simulate(c: MnavCompany, base: Prices, live: Prices, s: Scenario): Result {
  const now = values(c, live);
  const snap = values(c, base);
  const next = values(c, live, s.shocks);
  const navNow = now.reduce((a, b) => a + b, 0);
  const navSnap = snap.reduce((a, b) => a + b, 0);
  const nav = next.reduce((a, b) => a + b, 0);

  const mainIdx = now.indexOf(Math.max(...now));
  const main = c.holdings[mainIdx];
  const mainPrice = live[main.coin] ?? null;

  const costKnown = c.holdings.every((h) => h.cost_usd !== null || !tracked(h.coin));
  const cost = costKnown ? c.holdings.reduce((a, h) => a + (tracked(h.coin) ? (h.cost_usd ?? 0) : (h.value_usd ?? 0)), 0) : null;
  const pnl = cost !== null && cost > 0 ? nav - cost : null;

  // Market cap implied by CoinGecko's mNAV at its own prices, then moved by beta x main coin shock.
  const mcap = c.m_nav !== null ? c.m_nav * navSnap : null;
  const shareMove = Math.max(0, 1 + (s.beta * (s.shocks[main.coin] ?? 0)) / 100);
  const others = navNow - now[mainIdx];
  const othersNext = nav - next[mainIdx];

  return {
    main: main.coin,
    mainAmount: main.amount,
    navNow,
    nav,
    cost,
    pnl,
    pnlPct: pnl !== null && cost ? pnl / cost : null,
    mnavNow: mcap !== null && navNow > 0 ? mcap / navNow : null,
    mnav: mcap !== null && nav > 0 ? (mcap * shareMove) / nav : null,
    breakEven: cost !== null && main.amount > 0 && tracked(main.coin) ? Math.max(0, (cost - othersNext) / main.amount) : null,
    mnavOneAt: mcap !== null && mainPrice !== null && main.amount > 0 && mcap > others ? (mcap - others) / main.amount : null,
  };
}

/** mNAV across a range of shocks to the main coin (other coins as in the scenario), for the stress curve. */
export function stressCurve(c: MnavCompany, base: Prices, live: Prices, s: Scenario, from = -80, to = 200, step = 5) {
  const main = simulate(c, base, live, s).main;
  const out: { shock: number; mnav: number | null; pnlPct: number | null }[] = [];
  for (let x = from; x <= to; x += step) {
    const r = simulate(c, base, live, { ...s, shocks: { ...s.shocks, [main]: x } });
    out.push({ shock: x, mnav: r.mnav, pnlPct: r.pnlPct });
  }
  return out;
}
