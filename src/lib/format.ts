// Number display rules: null/NaN shows "--", never -0, never scientific notation,
// compact values abbreviate (K/M/B/T), detailed values show the full number,
// negatives carry a true minus sign (U+2212), never a hyphen.

const DASH = "--";
export const MINUS = "−";
/** Swap a leading hyphen-minus for the typographic minus. */
const minus = (s: string) => s.replace(/^([<>]?)-/, `$1${MINUS}`);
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

const grouped = (n: number, decimals: number) =>
  n.toLocaleString("en-US", { minimumFractionDigits: decimals, maximumFractionDigits: decimals });

/** SOL amount. Compact: 10.02M. Detailed: 10,020,373.21 */
export function sol(n: number | null | undefined, mode: "compact" | "detailed" = "compact"): string {
  if (!ok(n)) return DASH;
  if (n === 0) return "0";
  const a = Math.abs(n);
  if (a < 0.0001) return n > 0 ? "<0.0001" : `>${MINUS}0.0001`;
  if (mode === "compact" && a >= 1000) return minus(noNegZero(abbreviate(n, 2)));
  return minus(noNegZero(grouped(n, a >= 1 ? 2 : 4)));
}

/** USD value. Compact: $594.8M. Detailed: $594,753,136 */
export function usd(n: number | null | undefined, mode: "compact" | "detailed" = "compact"): string {
  if (!ok(n)) return DASH;
  if (n === 0) return "$0.00";
  const a = Math.abs(n);
  if (a < 0.01) return n > 0 ? "<$0.01" : `>${MINUS}$0.01`;
  const sign = n < 0 ? MINUS : "";
  if (mode === "compact" && a >= 1000) return `${sign}$${abbreviate(a, 1)}`;
  return `${sign}$${grouped(a, a >= 1000 ? 0 : 2)}`;
}

/** Ratio as percent: 1.001 -> 100.1% */
export function pct(r: number | null | undefined, opts: { signed?: boolean; decimals?: number } = {}): string {
  if (!ok(r)) return DASH;
  const d = opts.decimals ?? 1;
  const v = r * 100;
  if (v === 0) return `${(0).toFixed(d)}%`;
  if (Math.abs(v) < 10 ** -d) return `${v > 0 ? "<" : `>${MINUS}`}${(10 ** -d).toFixed(d)}%`;
  const s = v.toFixed(d);
  const out = minus(noNegZero(s));
  return `${opts.signed && v > 0 && !/^0\.0*$/.test(out) ? "+" : ""}${out}%`;
}

/** Multiple: 1.62x */
export function ratio(n: number | null | undefined): string {
  if (!ok(n)) return DASH;
  if (n === 0) return "0x";
  return `${n.toFixed(2)}x`;
}

/** A signed amount: +1,250 or −1,250, formatted by fn. */
export function signed(n: number | null | undefined, fn: (x: number) => string): string {
  if (!ok(n)) return DASH;
  const t = fn(Math.abs(n));
  return n > 0 ? `+${t}` : n < 0 ? `${MINUS}${t}` : t;
}

/** Whole SOL with thousands separators, for columns that must line up: 4,464,745 */
export function solInt(n: number | null | undefined): string {
  if (!ok(n)) return DASH;
  if (n !== 0 && Math.abs(n) < 1) return minus(n.toFixed(2));
  return minus(noNegZero(grouped(Math.round(n), 0)));
}

export const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/** 2026-12-02 -> Dec 2, 2026 (en-US order, fixed three-letter months whatever the runtime locale data says) */
export function day(iso: string | null | undefined): string {
  if (!iso) return DASH;
  const d = new Date(`${iso.slice(0, 10)}T00:00:00Z`);
  return Number.isNaN(d.getTime()) ? DASH : `${MONTHS[d.getUTCMonth()]} ${d.getUTCDate()}, ${d.getUTCFullYear()}`;
}

/** ms -> Sep 2025 */
export const monthYear = (ms: number) => { const d = new Date(ms); return `${MONTHS[d.getUTCMonth()]} ${d.getUTCFullYear()}`; };

/** 2026-12-02 -> Dec 2, for date columns inside one year */
export function dayShort(iso: string | null | undefined): string {
  const d = day(iso);
  return d === DASH ? d : d.replace(/, \d{4}$/, "");
}

/** ISO time -> Dec 3, 2026, 14:15 UTC */
export function stamp(iso: string | null | undefined): string {
  if (!iso || iso.length < 16) return day(iso);
  return `${day(iso)}, ${iso.slice(11, 16)} UTC`;
}

/** Milliseconds ago -> "now", "12 min ago", "8 h ago", "3 d ago" */
export function ago(ms: number): string {
  const m = Math.max(0, Math.round(ms / 60_000));
  if (m < 1) return "now";
  if (m < 60) return `${m} min ago`;
  const h = Math.round(m / 60);
  if (h < 48) return `${h} h ago`;
  return `${Math.round(h / 24)} d ago`;
}

export const shortAddress = (a: string) => `${a.slice(0, 4)}…${a.slice(-4)}`;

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
