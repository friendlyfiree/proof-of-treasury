// Number display rules: null/NaN shows "--", never -0, never scientific notation,
// compact values abbreviate (K/M/B/T), detailed values show the full number.

const DASH = "--";
const ok = (n: number | null | undefined): n is number => typeof n === "number" && Number.isFinite(n);
const noNegZero = (s: string) => (/^-[0.,%x$]*$/.test(s.replace(/[A-Z]/g, "")) ? s.slice(1) : s);

const SUFFIX = [
  { v: 1e12, s: "T" },
  { v: 1e9, s: "B" },
  { v: 1e6, s: "M" },
  { v: 1e3, s: "K" },
];

function abbreviate(n: number, digits: number): string {
  const a = Math.abs(n);
  for (let i = SUFFIX.length - 1; i >= 0; i--) {
    const { v, s } = SUFFIX[i];
    const next = SUFFIX[i - 1];
    if (a >= v && (!next || a < next.v)) {
      const x = n / v;
      const fixed = x.toFixed(Math.abs(x) >= 100 ? Math.max(0, digits - 1) : digits);
      // 999,999 would round to "1000K": show it in the next unit instead
      if (next && Math.abs(Number(fixed)) >= 1000) return `${(n / next.v).toFixed(digits).replace(/(\.\d*?)0+$/, "$1").replace(/\.$/, "")}${next.s}`;
      return `${fixed.replace(/(\.\d*?)0+$/, "$1").replace(/\.$/, "")}${s}`;
    }
  }
  return n.toFixed(digits);
}

// Thousands separators without Intl: a page's first Intl call loads the browser's number data, a long task while the
// page hydrates, and each toLocaleString call builds a new formatter. Rounds as Intl does: on the number as written,
// half away from zero (94.675 -> 94.68).
function grouped(n: number, decimals: number): string {
  const a = Math.abs(n);
  const written = String(a);
  if (written.includes("e") || a >= 1e15) return n.toLocaleString("en-US", { minimumFractionDigits: decimals, maximumFractionDigits: decimals });
  let [int, frac = ""] = written.split(".");
  if (frac.length > decimals) {
    const up = frac.charCodeAt(decimals) >= 53; // the first dropped digit is 5 or more
    frac = frac.slice(0, decimals);
    if (up) {
      const d = (int + frac).split("");
      let i = d.length - 1;
      for (; i >= 0 && d[i] === "9"; i--) d[i] = "0";
      if (i < 0) d.unshift("1");
      else d[i] = String(Number(d[i]) + 1);
      int = d.slice(0, d.length - decimals).join("");
      frac = d.slice(d.length - decimals).join("");
    }
  } else frac = frac.padEnd(decimals, "0");
  return `${n < 0 || Object.is(n, -0) ? "-" : ""}${int.replace(/\B(?=(\d{3})+$)/g, ",")}${decimals ? `.${frac}` : ""}`;
}

/** A plain number as toLocaleString("en-US") prints it, with up to `max` decimals: 1,028 or 1,045.5 */
export function num(n: number, max = 0): string {
  const s = grouped(n, max);
  return max ? s.replace(/\.?0+$/, "") : s;
}

/** A count with its noun: "1 address", "3 addresses". */
export const count = (n: number, one: string, many = `${one}s`) => `${num(n)} ${n === 1 ? one : many}`;

/** SOL amount. Compact: 10.02M. Detailed: 10,020,373, decimals only under 1,000. Exact, for receipts: 10,020,373.21 */
export function sol(n: number | null | undefined, mode: "compact" | "detailed" | "exact" = "compact"): string {
  if (!ok(n)) return DASH;
  if (n === 0) return "0";
  const a = Math.abs(n);
  if (a < 0.0001) return n > 0 ? "<0.0001" : ">-0.0001";
  if (mode === "compact" && a >= 1000) return noNegZero(abbreviate(n, 2));
  if (mode === "detailed" && a >= 1000) return noNegZero(grouped(n, 0));
  return noNegZero(grouped(n, a >= 1 ? 2 : 4));
}

/** Signed SOL change, the one sign style of the site: +226,396 or -300.50. */
export const solChange = (n: number | null | undefined) => (ok(n) && n > 0 ? `+${sol(n, "detailed")}` : sol(n, "detailed"));

/** USD value. Compact: $594.8M. Detailed: $594,753,136 */
export function usd(n: number | null | undefined, mode: "compact" | "detailed" = "compact"): string {
  if (!ok(n)) return DASH;
  if (n === 0) return "$0.00";
  const a = Math.abs(n);
  if (a < 0.01) return n > 0 ? "<$0.01" : ">-$0.01";
  const sign = n < 0 ? "-" : "";
  if (mode === "compact" && a >= 1000) return `${sign}$${abbreviate(a, 1)}`;
  return `${sign}$${grouped(a, a >= 1000 ? 0 : 2)}`;
}

/** Ratio as percent: 1.001 -> 100.1% */
export function pct(r: number | null | undefined, opts: { signed?: boolean; decimals?: number } = {}): string {
  if (!ok(r)) return DASH;
  const d = opts.decimals ?? 1;
  const v = r * 100;
  if (v === 0) return `${(0).toFixed(d)}%`;
  if (Math.abs(v) < 10 ** -d) return `${v > 0 ? "<" : ">-"}${(10 ** -d).toFixed(d)}%`;
  const s = v.toFixed(d);
  const out = noNegZero(s);
  return `${opts.signed && v > 0 && !/^0\.0*$/.test(out) ? "+" : ""}${out}%`;
}

/** Multiple: 1.62x */
export function ratio(n: number | null | undefined): string {
  if (!ok(n)) return DASH;
  if (n === 0) return "0x";
  return `${n.toFixed(2)}x`;
}

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/** 2026-12-02 -> 2 Dec 2026 */
export function day(iso: string | null | undefined): string {
  if (!iso) return DASH;
  const d = new Date(`${iso.slice(0, 10)}T00:00:00Z`);
  // written out, not toLocaleDateString: newer ICU data prints September as "Sept" in en-GB, and server and browser may differ
  return Number.isNaN(d.getTime()) ? DASH : `${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]} ${d.getUTCFullYear()}`;
}

/** First and last four characters; an Avalanche validator keeps its NodeID- prefix. */
export const shortAddress = (a: string) => (a.startsWith("NodeID-") ? `NodeID-${a.slice(7, 11)}...${a.slice(-4)}` : `${a.slice(0, 4)}...${a.slice(-4)}`);

const LEGAL = /,?\s+(Inc\.?|Corp\.?|Corporation|Ltd\.?|Limited|PLC|S\.A\.|AG|SE|N\.V\.|Co\.,?\s*Ltd\.?|Co\.?|Holdings?|Group|L\.P\.)$/i;

/** A short, recognizable name to show next to a ticker: the issuer brand for funds, the company name without legal suffixes. */
export function shortName(name: string | null | undefined, kind?: string): string {
  if (!name) return "";
  let s = name.replace(/\s*\((formerly|previously|acquired|filed)[^)]*\)/gi, "").replace(/\s*\([^)]*\)\s*$/, "").trim();
  if (kind === "etf") s = (s.match(/^(.+?)\s+(Solana|Physical|Nasdaq|Bitcoin|Ethereum|Ether)\b/i)?.[1] ?? s).replace(/\s+The$/i, "");
  for (let i = 0; i < 2; i++) s = s.replace(LEGAL, "").trim();
  if (kind === "government") return s; // ministries and agencies read badly cut short
  return s.length > 20 ? `${s.slice(0, 19).trimEnd()}.` : s;
}

/** Below this USD value an attributed holding counts as emptied: shown with a note, left out of summaries. */
export const DUST_USD = 1000;
