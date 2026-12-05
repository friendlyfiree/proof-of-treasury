/**
 * How what we found at a holder's addresses compares with what it discloses.
 * One place for the thresholds and the words, so every page, card and badge says the same thing.
 */

export type Status = "matches" | "above" | "partial" | "not_found" | "stale" | "no_figure";

/** 98% to 102% of the disclosed figure counts as a match: staking rewards and small moves land between disclosures. */
export const MATCH_LOW = 0.98;
export const MATCH_HIGH = 1.02;
/** A disclosed figure older than one quarter is shown as old: the comparison says little about today. */
export const STALE_DAYS = 92;

const DAY = 86_400_000;
export const ageDays = (asOf: string, at: string) => Math.floor((Date.parse(at.slice(0, 10)) - Date.parse(asOf.slice(0, 10))) / DAY);

/** asOf is the date of the disclosed figure, at the date of our read; without them a figure is never called old. */
export function statusOf(coverage: number | null | undefined, asOf?: string | null, at?: string | null): Status {
  if (coverage === null || coverage === undefined) return "no_figure";
  if (asOf && at && ageDays(asOf, at) > STALE_DAYS) return "stale";
  if (coverage < 0.01) return "not_found";
  if (coverage > MATCH_HIGH) return "above";
  return coverage >= MATCH_LOW ? "matches" : "partial";
}

/** 98% or more of the disclosed figure found, whatever the age of the figure: the count the headlines use. */
export const atLeast = (coverage: number | null | undefined) => coverage !== null && coverage !== undefined && coverage >= MATCH_LOW;

type Tone = "verified" | "link" | "partial" | "none";
export const STATUS: Record<Status, { label: string; short: string; tone: Tone; note: string }> = {
  matches: { label: "Matches disclosure", short: "Matches", tone: "verified", note: "98% to 102% of the disclosed figure is at these addresses." },
  above: {
    label: "Above disclosure",
    short: "Above",
    tone: "link",
    note: "More than the disclosed figure is at these addresses, usually because the figure is older than the latest staking rewards or purchases.",
  },
  partial: {
    label: "Partly found",
    short: "Partly found",
    tone: "partial",
    note: "The rest is not yet attributed: custody addresses we have not traced, or coins staked where we do not read them. It is not a finding about the holder.",
  },
  not_found: { label: "Not yet found on-chain", short: "Not yet found", tone: "none", note: "None of the disclosed figure is at addresses we have attributed yet." },
  stale: {
    label: "Old disclosure",
    short: "Old figure",
    tone: "none",
    note: `The disclosed figure is more than ${STALE_DAYS} days old, so the comparison says little about today.`,
  },
  no_figure: { label: "No disclosed figure", short: "No figure", tone: "none", note: "There is no disclosed figure to compare with." },
};

/** Badge colours per tone, on the site's tokens. */
export const TONE_CLS: Record<Tone, string> = {
  verified: "border-verified/40 bg-verified-bg text-verified",
  link: "border-link/40 text-link",
  partial: "border-partial/40 bg-partial-bg text-partial",
  none: "border-border-strong bg-none-bg text-none",
};
