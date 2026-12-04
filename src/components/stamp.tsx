import type { ReactNode } from "react";

/**
 * The one status mark on the site: a rubber stamp with a double rule, as printed on the proof receipt.
 * Same word, same shape at every size: in a table row, on a holder page, on a receipt, on a share card.
 */
export type StampKind = "verified" | "partial" | "above" | "found" | "held" | "live" | "changed" | "void";

const WORD: Record<StampKind, string> = {
  verified: "Verified",
  partial: "Partly verified",
  above: "More than reported",
  found: "Found on-chain",
  held: "Held on-chain",
  live: "Re-checked live",
  changed: "Changed since snapshot",
  void: "Void",
};

// ink on the dark page, ink on thermal paper
const INK: Record<StampKind, [string, string]> = {
  verified: ["text-verified border-verified", "text-ink-verified border-ink-verified"],
  partial: ["text-partial border-partial", "text-ink-partial border-ink-partial"],
  above: ["text-link border-link", "text-ink-above border-ink-above"],
  found: ["text-muted-foreground border-muted-foreground", "text-paper-ink border-paper-ink"],
  held: ["text-muted-foreground border-muted-foreground", "text-paper-ink border-paper-ink"],
  live: ["text-link border-link", "text-ink-above border-ink-above"],
  changed: ["text-partial border-partial", "text-ink-partial border-ink-partial"],
  void: ["text-muted-foreground border-muted-foreground", "text-paper-ink border-paper-ink"],
};

const SIZE = {
  sm: "border-[3px] px-1 text-xs leading-4 opacity-90",
  md: "border-[3px] px-2.5 py-0.5 text-sm",
  lg: "border-[4px] px-3.5 py-1.5 text-xl",
} as const;
const TILT = { sm: -1, md: -3, lg: -6 } as const;

export function Stamp({
  kind,
  size = "sm",
  paper = false,
  detail,
  tilt,
  className = "",
}: {
  kind: StampKind;
  size?: keyof typeof SIZE;
  paper?: boolean;
  /** second line, e.g. "100.2% · slot 477,000,731" (md and lg only) */
  detail?: ReactNode;
  /** rotation in degrees; each size has its own default */
  tilt?: number;
  className?: string;
}) {
  return (
    <span
      className={`inline-flex flex-col items-center border-double font-mono font-bold whitespace-nowrap uppercase ${SIZE[size]} ${INK[kind][paper ? 1 : 0]} ${paper ? "mix-blend-multiply" : ""} ${className}`}
      style={{ letterSpacing: "0.08em", rotate: `${tilt ?? TILT[size]}deg` }}
    >
      <span>{WORD[kind]}</span>
      {detail && size !== "sm" ? <span className="text-xs font-semibold tracking-[0.06em] normal-case">{detail}</span> : null}
    </span>
  );
}

/** Text for a holder with no stamp yet. Never "missing" or "hidden". */
export const NOT_YET = "not yet attributed";
