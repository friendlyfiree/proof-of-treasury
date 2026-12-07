// mNAV scenario math. Pure functions, used by the mNAV Lab in the browser.
//
// mNAV = market cap / value of the crypto held (NAV). Coingecko gives mNAV and the holdings, so the
// implied market cap is mNAV x NAV at Coingecko's prices. In a scenario, each coin moves by its own
// shock, the share price moves by beta x the shock of the company's main coin, and holdings in other
// coins keep their value.

import type { MnavCompany } from "./data";

/** Coins with their own slider and filter. Every other treasury coin moves with the OTHERS slider. */
export const COINS = ["bitcoin", "ethereum", "solana"] as const;
export const OTHERS = "others";
/** Every coin Coingecko lists treasury companies for, as in pipeline/lib/coins.ts. */
export const TICKER: Record<string, string> = {
  bitcoin: "BTC",
  ethereum: "ETH",
  solana: "SOL",
  "avalanche-2": "AVAX",
  binancecoin: "BNB",
  hyperliquid: "HYPE",
  ripple: "XRP",
  dogecoin: "DOGE",
  sui: "SUI",
  litecoin: "LTC",
  tron: "TRX",
  "worldcoin-wld": "WLD",
  rain: "RAIN",
  "the-open-network": "TON",
  bittensor: "TAO",
  ethena: "ENA",
  chainlink: "LINK",
  near: "NEAR",
  "pump-fun": "PUMP",
  zcash: "ZEC",
};
export const TREASURY_COINS = Object.keys(TICKER);
const STABLE: Record<string, string> = { tether: "USDT", "usd-coin": "USDC" }; // held by some government wallets, not treasury coins
export const coinLabel = (c: string) => (c === OTHERS ? "OTHER" : (TICKER[c] ?? STABLE[c] ?? c.split("-")[0].toUpperCase()));
const isMain = (coin: string) => (COINS as readonly string[]).includes(coin);
/** Shock of a coin in a scenario: its own slider, or the OTHERS slider. */
export const shockOf = (shocks: Record<string, number>, coin: string) => shocks[coin] ?? (isMain(coin) ? 0 : (shocks[OTHERS] ?? 0));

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
  /** risk score 0-100 in this scenario, see riskParts */
  risk: number | null;
  /** cost: 0 when the main coin is 50%+ above break-even, 0.5 at break-even, 1 when 50%+ below it. valuation: 0 at mNAV 1.5+, 1 at mNAV 0.5 or less */
  riskParts: { cost: number | null; valuation: number | null };
};

export type RiskLevel = "LOW" | "MEDIUM" | "HIGH";
export const riskLevel = (score: number | null): RiskLevel | null => (score === null ? null : score >= 67 ? "HIGH" : score >= 34 ? "MEDIUM" : "LOW");
const clamp01 = (x: number) => Math.min(1, Math.max(0, x));

const tracked = (coin: string) => Object.hasOwn(TICKER, coin);

/** Value of each holding at the given prices; untracked coins keep Coingecko's value. */
function values(c: MnavCompany, prices: Prices, shocks: Record<string, number> = {}) {
  return c.holdings.map((h) => {
    const p = prices[h.coin];
    if (!tracked(h.coin) || p === null || p === undefined) return h.value_usd ?? 0;
    return h.amount * p * (1 + shockOf(shocks, h.coin) / 100);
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

  // Market cap implied by Coingecko's mNAV at its own prices, then moved by beta x main coin shock.
  const mcap = c.m_nav !== null ? c.m_nav * navSnap : null;
  const shareMove = Math.max(0, 1 + (s.beta * shockOf(s.shocks, main.coin)) / 100);
  const others = navNow - now[mainIdx];
  const othersNext = nav - next[mainIdx];
  const breakEven = cost !== null && main.amount > 0 && tracked(main.coin) ? Math.max(0, (cost - othersNext) / main.amount) : null;
  const mnav = mcap !== null && nav > 0 ? (mcap * shareMove) / nav : null;

  // Risk: half how close the holdings are to their cost, half how far the stock trades below its crypto.
  const priceNext = mainPrice !== null ? mainPrice * (1 + shockOf(s.shocks, main.coin) / 100) : null;
  const cushion = breakEven !== null && priceNext ? 1 - breakEven / priceNext : null;
  const riskParts = { cost: cushion !== null ? clamp01(0.5 - cushion) : null, valuation: mnav !== null ? clamp01(1.5 - mnav) : null };
  const parts = [riskParts.cost, riskParts.valuation].filter((x): x is number => x !== null);
  const risk = parts.length ? Math.round((100 * parts.reduce((a, b) => a + b, 0)) / parts.length) : null;

  return {
    main: main.coin,
    mainAmount: main.amount,
    navNow,
    nav,
    cost,
    pnl,
    pnlPct: pnl !== null && cost ? pnl / cost : null,
    mnavNow: mcap !== null && navNow > 0 ? mcap / navNow : null,
    mnav,
    breakEven,
    mnavOneAt: mcap !== null && mainPrice !== null && main.amount > 0 && mcap > others ? (mcap - others) / main.amount : null,
    risk,
    riskParts,
  };
}

/** mNAV, P&L and risk across a range of shocks to the main coin (other coins as in the scenario), for the stress curve. */
export function stressCurve(c: MnavCompany, base: Prices, live: Prices, s: Scenario, from = -80, to = 200, step = 5) {
  const main = simulate(c, base, live, s).main;
  const out: { shock: number; mnav: number | null; pnlPct: number | null; risk: number | null }[] = [];
  for (let x = from; x <= to; x += step) {
    const r = simulate(c, base, live, { ...s, shocks: { ...s.shocks, [main]: x } });
    out.push({ shock: x, mnav: r.mnav, pnlPct: r.pnlPct, risk: r.risk });
  }
  return out;
}
