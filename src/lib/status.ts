import * as f from "./format";

/**
 * How what we found at a holder's addresses compares with what it discloses.
 * One place for the thresholds and the words, so every page, card and badge says the same thing.
 * The age of the disclosed figure is shown next to the result as its own tag, never in place of it.
 */

export type Status = "matches" | "above" | "partial" | "not_found" | "not_attributed" | "zero" | "no_figure";
/** The verify feed's status field as it was first published, kept stable: "stale" there means any result against an old figure. */
export type FeedStatus = "matches" | "above" | "partial" | "not_found" | "stale" | "no_figure";

/** 98% to 102% of the disclosed figure counts as a match: staking rewards and small moves land between disclosures. */
export const MATCH_LOW = 0.98;
export const MATCH_HIGH = 1.02;
/** A disclosed figure older than one quarter gets its date as a tag: the comparison says less about today. */
export const STALE_DAYS = 92;

const DAY = 86_400_000;
export const ageDays = (asOf: string, at: string) => Math.floor((Date.parse(at.slice(0, 10)) - Date.parse(asOf.slice(0, 10))) / DAY);

/** A disclosed figure more than STALE_DAYS older than our read. */
export const isOld = (asOf: string | null | undefined, at: string | null | undefined) => !!asOf && !!at && ageDays(asOf, at) > STALE_DAYS;

export function statusOf(coverage: number | null | undefined): Status {
  if (coverage === null || coverage === undefined) return "no_figure";
  if (coverage < 0.01) return "not_found";
  if (coverage > MATCH_HIGH) return "above";
  return coverage >= MATCH_LOW ? "matches" : "partial";
}

/** The feed's first status field for a result: holders without addresses read not_found, a reported zero no_figure. */
export function feedStatus(s: Status, old: boolean): FeedStatus {
  if (s === "not_attributed") return "not_found";
  if (s === "zero" || s === "no_figure") return "no_figure";
  return old ? "stale" : s;
}

/**
 * What a fund's addresses held the day after its last figure, and the SOL that moved since: net, in (+) or out (-). Set
 * when that total matched the figure and today's is short of it: the rest left after the report, it is not missing.
 */
export type LeftSince = { on: string; total_sol: number; coverage: number; net: number };
/** The status words of such a fund, in place of "Partly found". */
export const matchedOn = (l: LeftSince) => `Matched ${f.day(l.on)}`;
export const leftSinceNote = (l: LeftSince) =>
  `These addresses held ${f.num(Math.round(l.total_sol))} SOL on ${f.day(l.on)}, the day after the figure's date, which is ${f.pct(l.coverage)} of it. Since then ${f.num(Math.round(Math.abs(l.net)))} SOL net has left them.`;

/** 98% or more of the disclosed figure found, whatever the age of the figure: the count the headlines use. */
export const atLeast = (coverage: number | null | undefined) => coverage !== null && coverage !== undefined && coverage >= MATCH_LOW;

type Tone = "verified" | "link" | "partial" | "none";
export const STATUS: Record<Status, { label: string; short: string; tone: Tone; note: string }> = {
  matches: { label: "Matches disclosure", short: "Matches", tone: "verified", note: "98% to 102% of the disclosed figure is at these addresses." },
  above: {
    label: "Above disclosure",
    short: "Above",
    tone: "link",
    note: "More is at these addresses than the last disclosed figure, usually because the figure is older than the latest staking rewards or purchases.",
  },
  partial: {
    label: "Partly found",
    short: "Partly found",
    tone: "partial",
    note: "The rest is not yet attributed: custody addresses we have not traced, or coins staked where we do not read them. It is not a finding about the holder.",
  },
  not_found: { label: "Not yet found on-chain", short: "Not yet found", tone: "none", note: "The addresses attributed so far hold none, or almost none, of the disclosed figure." },
  not_attributed: { label: "Not attributed yet", short: "Not attributed", tone: "none", note: "No addresses are attributed to this holder yet, so its figure is not checked on-chain." },
  zero: { label: "Reports 0", short: "Reports 0", tone: "none", note: "The latest disclosed figure is zero." },
  no_figure: { label: "No disclosed figure", short: "No figure", tone: "none", note: "There is no disclosed figure to compare with." },
};

/** The note for the date tag a figure older than STALE_DAYS carries. */
export const OLD_NOTE = `The disclosed figure is more than ${STALE_DAYS} days old, so the comparison says less about today.`;

/** Badge colours per tone, on the site's tokens. */
export const TONE_CLS: Record<Tone, string> = {
  verified: "border-verified/40 bg-verified-bg text-verified",
  link: "border-link/40 text-link",
  partial: "border-partial/40 bg-partial-bg text-partial",
  none: "border-border-strong bg-none-bg text-none",
};
