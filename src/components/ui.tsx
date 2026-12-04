import type { ReactNode } from "react";
import * as f from "@/lib/format";

/** Numbers always render in tabular monospace; the title carries the raw value. */
export function Num({ value, children, className = "" }: { value: number | null | undefined; children: ReactNode; className?: string }) {
  return (
    <span className={`font-mono tabular-nums ${className}`} title={value === null || value === undefined ? undefined : String(value)}>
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
    <Num value={r} className={tone}>
      {f.pct(r, { signed: true })}
    </Num>
  );
}

/** Signed change in SOL: +1,250.00 or -300.50, "--" when unknown. */
export function SolChange({ n }: { n: number | null | undefined }) {
  const tone = n === null || n === undefined || n === 0 ? "" : n > 0 ? "text-positive" : "text-negative";
  const text = f.sol(n, "detailed");
  return (
    <Num value={n} className={tone}>
      {n !== null && n !== undefined && n > 0 ? `+${text}` : text}
    </Num>
  );
}

export type CoverageLevel = "verified" | "partial" | "none";

export function coverageLevel(c: number | null): CoverageLevel {
  if (c === null) return "none";
  return c >= 0.98 ? "verified" : "partial";
}

const LEVEL = {
  verified: { label: "Verified on-chain", short: "Verified", cls: "border-verified/40 bg-verified-bg text-verified" },
  partial: { label: "Partly verified", short: "Partly verified", cls: "border-partial/40 bg-partial-bg text-partial" },
  none: { label: "Not yet verified on-chain", short: "Not yet verified", cls: "border-border-strong bg-none-bg text-none" },
} as const;

/** short: for a Status column, where the header already says what is verified */
export function CoverageBadge({ coverage, short = false }: { coverage: number | null; short?: boolean }) {
  const l = LEVEL[coverageLevel(coverage)];
  return <span className={`inline-flex items-center border px-1.5 py-px text-[12px] font-medium uppercase tracking-wider whitespace-nowrap ${l.cls}`} title={l.label}>{short ? l.short : l.label}</span>;
}

export function CoverageBar({ coverage }: { coverage: number | null }) {
  if (coverage === null) return <span className="text-muted-foreground">--</span>;
  const level = coverageLevel(coverage);
  const width = Math.min(coverage, 1) * 100;
  return (
    <span className="inline-flex items-center gap-2">
      <span className="h-1 w-14 overflow-hidden bg-muted" aria-hidden="true">
        <span className={`block h-full ${level === "verified" ? "bg-verified" : "bg-partial"}`} style={{ width: `${width}%` }} />
      </span>
      <Num value={coverage}>{f.pct(coverage)}</Num>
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

export const RISK_NOTE = "Risk 0-100: half how close the holdings are to their cost, half how far the stock trades below the crypto it holds. A * marks a score from one half only, when CoinGecko gives no cost or no mNAV.";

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
