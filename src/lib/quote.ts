import * as f from "@/lib/format";

/** A fund's last close and that day's change, from Alpha Vantage: the US quote, or the listing of a fund outside SoSoValue's US list. */
export type ShareQuote = { day: string; price: number; change_pct: number; currency: string; venue: string | null };

const CURRENCY: Record<string, string> = { USD: "$", EUR: "€", CAD: "C$" };

/** The change with its direction as a sign, so it never relies on color alone. */
export const quoteTone = (q: ShareQuote) => (q.change_pct > 0 ? "text-positive" : q.change_pct < 0 ? "text-negative" : "text-muted-foreground");
export const quoteChange = (q: ShareQuote) => `${q.change_pct > 0 ? "▲" : q.change_pct < 0 ? "▼" : ""} ${f.pct(Math.abs(q.change_pct), { decimals: 2 })}`.trim();
export const quotePrice = (q: ShareQuote) => `${CURRENCY[q.currency] ?? `${q.currency} `}${q.price.toFixed(2)}`;
export const quoteTitle = (q: ShareQuote) => `share ${quotePrice(q)}${q.venue ? ` on ${q.venue}` : ""}, ${f.pct(q.change_pct, { signed: true, decimals: 2 })} on ${f.day(q.day)} (Alpha Vantage)`;
