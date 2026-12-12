import Link from "next/link";
import type { ReactNode } from "react";
import * as f from "@/lib/format";
import { type LeftSince, OLD_NOTE, STATUS, type Status, TONE_CLS, atLeast, leftSinceNote, matchedOn } from "@/lib/status";

/** Numbers always render in tabular monospace; the title carries the exact value (a share as a percentage with two decimals). */
export function Num({ value, exact, children, className = "" }: { value: number | null | undefined; exact?: string; children: ReactNode; className?: string }) {
  const title = value === null || value === undefined ? undefined : (exact ?? value.toLocaleString("en-US", { maximumFractionDigits: 9 }));
  return (
    <span className={`font-mono tabular-nums ${className}`} title={title}>
      {children}
    </span>
  );
}

export const Sol = ({ n, mode = "compact" }: { n: number | null | undefined; mode?: "compact" | "detailed" }) => (
  <Num value={n}>{f.sol(n, mode)}</Num>
);

export const Usd = ({ n, mode = "compact" }: { n: number | null | undefined; mode?: "compact" | "detailed" }) => (
  <Num value={n}>{f.usd(n, mode)}</Num>
);

export function Change({ r }: { r: number | null | undefined }) {
  const tone = r === null || r === undefined || r === 0 ? "" : r > 0 ? "text-positive" : "text-negative";
  return (
    <Num value={r} exact={f.pct(r, { signed: true, decimals: 2 })} className={tone}>
      {f.pct(r, { signed: true })}
    </Num>
  );
}

/** Signed change in SOL: +1,250 or -300.50, "--" when unknown. */
export function SolChange({ n }: { n: number | null | undefined }) {
  const tone = n === null || n === undefined || n === 0 ? "" : n > 0 ? "text-positive" : "text-negative";
  return (
    <Num value={n} className={tone}>
      {f.solChange(n)}
    </Num>
  );
}

/**
 * short: for a Status column, where the header already says what is compared.
 * unit: the coin, so a reported zero reads "Reports 0 SOL".
 * oldAsOf: the date of a disclosed figure older than a quarter, shown as its own tag next to the result.
 */
export function CoverageBadge({ status, short = false, unit, oldAsOf, leftSince }: { status: Status; short?: boolean; unit?: string; oldAsOf?: string | null; leftSince?: LeftSince | null }) {
  const s = STATUS[status];
  const badge = (
    <span
      className={`inline-flex items-center border px-1.5 py-px text-[12px] font-medium uppercase tracking-wider whitespace-nowrap ${TONE_CLS[leftSince ? "verified" : s.tone]}`}
      title={leftSince ? leftSinceNote(leftSince) : `${s.label}. ${s.note}`}
    >
      {leftSince ? (short ? matchedOn(leftSince).replace(/ \d{4}$/, "") : matchedOn(leftSince)) : status === "zero" && unit ? `${s.label} ${unit}` : short ? s.short : s.label}
    </span>
  );
  if (!oldAsOf) return badge;
  return (
    <span className="inline-flex flex-wrap items-center gap-1">
      {badge}
      <OldTag asOf={oldAsOf} />
    </span>
  );
}

/** The date of a disclosed figure more than a quarter older than the on-chain read, next to the result. */
export function OldTag({ asOf }: { asOf: string }) {
  return (
    <span className="inline-flex items-center border border-accent/40 px-1.5 py-px text-[12px] tracking-wider whitespace-nowrap text-accent uppercase" title={OLD_NOTE}>
      Figure {f.day(asOf)}
    </span>
  );
}

export function CoverageBar({ coverage }: { coverage: number | null }) {
  if (coverage === null) return <span className="text-muted-foreground">--</span>;
  const width = Math.min(coverage, 1) * 100;
  return (
    <span className="inline-flex items-center gap-2">
      <span className="h-1 w-14 overflow-hidden bg-muted" aria-hidden="true">
        <span className={`block h-full ${atLeast(coverage) ? "bg-verified" : "bg-partial"}`} style={{ width: `${width}%` }} />
      </span>
      <Num value={coverage} exact={f.pct(coverage, { decimals: 2 })}>{f.pct(coverage)}</Num>
    </span>
  );
}

export function Stat({ label, value, note }: { label: string; value: ReactNode; note?: ReactNode }) {
  return (
    <div className="border border-border bg-card p-4">
      <p className="text-[12px] uppercase tracking-[0.16em] text-muted-foreground">{label}</p>
      <p className="mt-1.5 text-2xl font-medium tracking-tight tabular-nums">{value}</p>
      {note ? <p className="mt-1 text-xs text-muted-foreground">{note}</p> : null}
    </div>
  );
}

export function ExtLink({ href, children, className = "" }: { href: string; children: ReactNode; className?: string }) {
  return (
    <a href={href} target="_blank" rel="noopener noreferrer" className={`text-link underline-offset-2 hover:underline ${className}`}>
      {children}
    </a>
  );
}

export const solscan = (address: string) => `https://solscan.io/account/${address}`;

/** Opens a holder's proof and re-reads its addresses live, as VERIFY <TICKER> does in the command line. */
export function VerifyLink({ id, ticker, className = "" }: { id: string; ticker: string; className?: string }) {
  return (
    <Link
      href={`/receipt/${id}?verify=1`}
      aria-label={`Verify ${ticker} live`}
      title={`Re-read ${ticker}'s addresses on-chain now and compare the sum with its disclosed figure`}
      className={`inline-flex items-center border border-border-strong px-1.5 py-px text-[12px] font-semibold tracking-[0.12em] whitespace-nowrap text-foreground hover:border-accent hover:text-accent ${className}`}
    >
      VERIFY
    </Link>
  );
}

export const RISK_NOTE = "Risk 0-100: half how close the holdings are to their cost, half how far the stock trades below the crypto it holds. A * marks a score from one half only, when Coingecko gives no cost or no mNAV.";

/** Treasury risk score 0-100 as a short bar and number: red 67+, amber 34-66, green below. */
export function Risk({ score, partial = false }: { score: number | null; partial?: boolean }) {
  if (score === null) return <span className="text-dim">--</span>;
  const [bg, fg] = score >= 67 ? ["bg-negative", "text-negative"] : score >= 34 ? ["bg-accent", "text-accent"] : ["bg-positive", "text-positive"];
  return (
    <span className="inline-flex items-center justify-end gap-2" title={partial ? `${RISK_NOTE} Only one half is known for this company.` : RISK_NOTE}>
      <span className="h-1 w-10 bg-border">
        <span className={`block h-full ${bg}`} style={{ width: `${score}%` }} />
      </span>
      <span className={`w-8 text-right tabular-nums ${fg}`}>
        {score}
        <span className="text-dim">{partial ? "*" : " "}</span>
      </span>
    </span>
  );
}
