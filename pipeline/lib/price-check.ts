// Coingecko reports a USD value for many treasury transactions. When the price it
// implies is far from that day's market price, the value is replaced by amount x day
// price and flagged, so a chart never draws a purchase at an impossible price.

/** Implied price must stay within this factor of the day's price to be kept. */
export const PRICE_BAND = 2;

export type Valued = {
  value: number | null;
  source: "cg" | "price" | "fixed" | null;
  /** Coingecko's own value when it was replaced */
  cg_value: number | null;
};

export function valueTx(amount: number, cgValue: number, dayPrice: number | null): Valued {
  const fromCg = cgValue > 0;
  if (fromCg && dayPrice && amount > 0) {
    const ratio = cgValue / amount / dayPrice;
    if (ratio > PRICE_BAND || ratio < 1 / PRICE_BAND) return { value: amount * dayPrice, source: "fixed", cg_value: cgValue };
  }
  if (fromCg) return { value: cgValue, source: "cg", cg_value: null };
  if (dayPrice !== null && dayPrice > 0) return { value: amount * dayPrice, source: "price", cg_value: null };
  return { value: null, source: null, cg_value: null };
}
