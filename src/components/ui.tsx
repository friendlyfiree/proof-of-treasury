import type { ReactNode } from "react";
import { NOT_YET, Stamp } from "@/components/stamp";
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

/** Signed change in SOL: +1,250 or −300, "--" when unknown. */
export function SolChange({ n }: { n: number | null | undefined }) {
  const tone = n === null || n === undefined || n === 0 ? "" : n > 0 ? "text-positive" : "text-negative";
  return (
    <Num value={n} className={tone}>
      {f.signed(n, (x) => f.solInt(x))}
    </Num>
  );
}

export type CoverageLevel = "verified" | "partial" | "none";

export function coverageLevel(c: number | null): CoverageLevel {
  if (c === null) return "none";
  return c >= 0.98 ? "verified" : "partial";
}

/** Status of a holder: the stamp when on-chain balances back the figure, plain words otherwise. */
export function CoverageBadge({ coverage, size = "sm" }: { coverage: number | null; short?: boolean; size?: "sm" | "md" }) {
  if (coverage === null) return <span className="text-xs text-dim">{NOT_YET}</span>;
  return <Stamp kind={coverage > 1.02 ? "above" : coverage >= 0.98 ? "verified" : "partial"} size={size} />;
}

export function CoverageBar({ coverage }: { coverage: number | null }) {
  if (coverage === null) return <span className="text-dim">--</span>;
  const level = coverageLevel(coverage);
  const width = Math.min(coverage, 1) * 100;
  return (
    <span className="inline-flex items-center gap-2">
      <span className="h-1 w-12 overflow-hidden bg-muted" aria-hidden="true">
        <span className={`block h-full origin-left ${level === "verified" ? "bg-verified" : "bg-partial"}`} style={{ transform: `scaleX(${width / 100})` }} />
      </span>
      <Num value={coverage} className="w-[7ch] text-right">{f.pct(coverage)}</Num>
    </span>
  );
}

export function ExtLink({ href, children, className = "" }: { href: string; children: ReactNode; className?: string }) {
  return (
    <a href={href} target="_blank" rel="noopener noreferrer" className={`underline decoration-border-strong underline-offset-4 transition-colors duration-[var(--dur-ui)] hover:text-accent hover:decoration-accent ${className}`}>
      {children}
    </a>
  );
}

export const solscan = (address: string) => `https://solscan.io/account/${address}`;

export const RISK_NOTE = "Risk 0-100: half how close the holdings are to their cost, half how far the stock trades below the crypto it holds.";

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

/** Short definitions for the terms the tables use, shown by Term. */
export const TERMS = {
  coverage: "Coverage: SOL found at the addresses attributed to the holder, divided by the SOL it reports. 98% or more is verified.",
  staked: "Share of the SOL found that sits in stake accounts.",
  etp: "ETP: exchange-traded product. In Europe most SOL funds are notes backed by SOL, listed like an ETF.",
  mnav: "mNAV: the company's market value divided by the value of the crypto it holds. Under 1, the stock trades below its crypto.",
  risk: RISK_NOTE,
  keys: "Keys: withdraw authorities that control the fund's stake accounts. Fewer keys, fewer signers.",
  topKey: "Share of the fund's SOL controlled by its largest key.",
  ofStake: "Share of the validator's whole stake that comes from the funds and companies we trace.",
  commission: "On-chain commission: the share of staking rewards the validator keeps, as set in its vote account.",
} as const;

/** A term with its definition on hover or keyboard focus. */
export function Term({ children, note, align = "center" }: { children: ReactNode; note: string; align?: "left" | "center" | "right" }) {
  const pos = align === "left" ? "left-0" : align === "right" ? "right-0" : "left-1/2 -translate-x-1/2";
  return (
    <span tabIndex={0} className="group/term relative cursor-help underline decoration-dim decoration-dotted underline-offset-4 outline-none focus-visible:text-foreground">
      {children}
      <span
        role="tooltip"
        className={`pointer-events-none absolute top-full z-30 mt-1.5 hidden w-64 border border-border-strong bg-card p-2.5 text-left font-sans text-xs leading-snug font-normal whitespace-normal text-foreground normal-case no-underline shadow-lg group-hover/term:block group-focus-visible/term:block ${pos}`}
      >
        {note}
      </span>
    </span>
  );
}
