// Matching headlines to holders with the hand-written data/registry/news-aliases.json. Pure functions, so the
// pipeline check (pipeline/check-news.ts) runs the same rules as the pages.

export type NewsItem = { title: string; url: string; source_name: string; posted_at: string; related_coin_ids: string[] };
export type Alias = {
  /** names that match alone, as written */
  strong?: string[];
  /** tickers in capitals between word boundaries */
  tickers?: string[];
  /** a ticker counts only with one of these words in the same title */
  ticker_needs?: string[];
  /** a name that counts only with one of its needs in the same title */
  weak?: { word: string; needs: string[] }[];
  /** a fund's issuer: counts with the word Solana and a fund word (ETF, fund, staking...) in the same title */
  issuer?: string;
};
/** skip: outlets whose links are left out, as their pages turn ordinary browsers away */
export type Aliases = { coins: string[]; skip?: string[]; holders: Record<string, Alias> };

const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
/** The word or phrase, as written (or ignoring case), not inside a longer word. */
export const hasWord = (title: string, word: string, ignoreCase = false) => new RegExp(`(^|[^A-Za-z0-9])${esc(word)}(?![A-Za-z0-9])`, ignoreCase ? "i" : "").test(title);

const SOLANA = (t: string) => hasWord(t, "Solana", true);
// an issuer with Solana counts only when the title is about a fund: "Fidelity adds LINK ..., SBI launches Solana venture" is not
const FUND = ["ETF", "ETFs", "ETP", "ETPs", "fund", "trust", "staking", "S-1", "filing", "inflows", "outflows"];
const aboutFund = (t: string) => FUND.some((w) => hasWord(t, w, true));

/** Whether a headline names this holder. */
export function namesHolder(title: string, a: Alias): boolean {
  if (a.strong?.some((w) => hasWord(title, w))) return true;
  if (a.tickers?.some((t) => hasWord(title, t) && (!a.ticker_needs || a.ticker_needs.some((n) => hasWord(title, n, true))))) return true;
  if (a.weak?.some((w) => hasWord(title, w.word) && w.needs.some((n) => hasWord(title, n, true)))) return true;
  return !!a.issuer && hasWord(title, a.issuer, true) && SOLANA(title) && aboutFund(title);
}

// "Solana" or "SOL" with "ETF(s)" or "ETP(s)" in the same part of the title, in either order; the same with other coins
// listed in between ("Solana, XRP ETFs"); or "Solana funds". "Bitcoin ETFs bleed, Solana rides RWA boom" is not.
const SOL_FUNDS = [
  /\b(?:Solana|SOL)\b[^,:;]*\bET[FP]s?\b/,
  /\bET[FP]s?\b[^,:;]*\b(?:Solana|SOL)\b/,
  /\b(?:Solana|SOL)(?:, [A-Z]\w+)*,? (?:and )?[A-Z]\w+ (?:[Ss]pot )?ET[FP]s?\b/,
  /\b(?:Solana|SOL) funds?\b/,
];

/** Whether a headline belongs on the ETF page: it is about the SOL ETFs as a group, or an issuer's Solana fund, or has a SOL fund's ticker. */
export function aboutSolanaFunds(title: string, aliases: Aliases): boolean {
  if (SOL_FUNDS.some((r) => r.test(title))) return true;
  return Object.values(aliases.holders).some((a) => !!a.issuer && namesHolder(title, a));
}

/** Up to n headlines that pass the test, newest first, at most three from one outlet and none from an outlet in skip. */
export function pick(items: NewsItem[], test: (title: string) => boolean, skip: string[] = [], n = 5): NewsItem[] {
  const from = new Map<string, number>();
  return items
    .filter((i) => !skip.includes(i.source_name) && test(i.title))
    .sort((a, b) => Date.parse(b.posted_at) - Date.parse(a.posted_at))
    .filter((i) => from.set(i.source_name, (from.get(i.source_name) ?? 0) + 1).get(i.source_name)! <= 3)
    .slice(0, n);
}
