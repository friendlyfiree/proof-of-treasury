// The bitcoin an iShares ETP holds, from the text of its product page: the series value divided by the index level.
// The page writes the series value in full ("USD 1,227,201,105") or shortened ("USD 1,078 M").
// Pure, so tests/analytics.test.mjs can run it on fixed text.

const UNIT: Record<string, number> = { K: 1e3, M: 1e6, B: 1e9 };
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
/** No iShares series is this small: a lower value means a unit we do not know, so the reading is refused and the last one is kept. */
const MIN_SERIES_USD = 1_000_000;

export function isharesBitcoin(text: string): { amount: number; as_of: string } {
  const series = text.match(/Series Value as of (\d{2})\/(\w{3})\/(\d{4}) USD ([\d,.]+)(?: ?([KMB])\b)?/);
  const index = text.match(/Index Level as of \d{2}\/\w{3}\/\d{4} USD ([\d,.]+)/);
  const num = (s: string | undefined) => (s ? Number(s.replace(/,/g, "")) : NaN);
  const value = num(series?.[4]) * (UNIT[series?.[5] ?? ""] ?? 1);
  const level = num(index?.[1]);
  if (!series || !value || !level) throw new Error("series value or index level not found (layout changed?)");
  if (value < MIN_SERIES_USD) throw new Error(`series value of ${value} USD is too small (unit changed?)`);
  return { amount: value / level, as_of: `${series[3]}-${String(MONTHS.indexOf(series[2]) + 1).padStart(2, "0")}-${series[1]}` };
}
