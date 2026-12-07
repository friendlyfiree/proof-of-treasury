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
export type Aliases = { coins: string[]; holders: Record<string, Alias> };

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

/** Whether a headline belongs on the ETF page: "ETF" and "Solana", an issuer with "Solana" about a fund, or a SOL fund's ticker. */
export function aboutSolanaFunds(title: string, aliases: Aliases): boolean {
  if (hasWord(title, "ETF") && SOLANA(title)) return true;
  return Object.values(aliases.holders).some((a) => !!a.issuer && namesHolder(title, a));
}

/** Up to n headlines that pass the test, newest first, one per URL. */
export function pick(items: NewsItem[], test: (title: string) => boolean, n = 5): NewsItem[] {
  return items
    .filter((i) => test(i.title))
    .sort((a, b) => Date.parse(b.posted_at) - Date.parse(a.posted_at))
    .slice(0, n);
}
