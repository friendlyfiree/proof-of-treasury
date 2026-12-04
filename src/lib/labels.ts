import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { gunzipSync } from "node:zlib";

// Exchange, custodian and OTC addresses on Solana are the analyst's private data and are not in this repository.
// They load from the POT_LABELS environment variable (gzip, then base64, of the file) or from .private/labels.json.
// What gets published is only the name matched on each fund transfer, never the list. Never log an address from here.

export type LabelKind = "exchange" | "custodian" | "otc";
/** [address, label, kind, confidence, source]; the environment copy carries the first three */
export type LabelRow = [string, string, LabelKind, ("high" | "medium" | "low")?, string?];
export type Label = { label: string; kind: LabelKind; org: string };

export const PRIVATE_LABELS = ".private/labels.json";

export function readLabelRows(root = process.cwd()): LabelRow[] {
  try {
    const env = process.env.POT_LABELS;
    if (env) return (JSON.parse(gunzipSync(Buffer.from(env, "base64")).toString("utf8")) as { labels: LabelRow[] }).labels;
    const path = join(root, PRIVATE_LABELS);
    if (existsSync(path)) return (JSON.parse(readFileSync(path, "utf8")) as { labels: LabelRow[] }).labels;
  } catch {
    // unreadable labels count as none
  }
  return [];
}

/** "Coinbase Prime" belongs to Coinbase: a deposit is named after the organization */
export const orgOf = (label: string) => label.replace(/\s+(prime|custody|hot wallet|cold wallet|deposit)$/i, "");

/** address -> label */
export function labelIndex(root?: string): Record<string, Label> {
  const out: Record<string, Label> = {};
  for (const [address, label, kind] of readLabelRows(root)) out[address] = { label, kind, org: orgOf(label) };
  return out;
}

const BASE58 = /^[1-9A-HJ-NP-Za-km-z]{32,44}$/;

/** Problems by row number, so a public log never shows an address. */
export function validateLabels(rows: LabelRow[]): string[] {
  const p: string[] = [];
  const seen = new Set<string>();
  rows.forEach(([address, label, kind, confidence], i) => {
    const at = `label row ${i + 1}`;
    if (!BASE58.test(address ?? "")) p.push(`${at}: not a Solana address`);
    if (seen.has(address)) p.push(`${at}: address listed twice`);
    seen.add(address);
    if (!label) p.push(`${at}: label missing`);
    if (!["exchange", "custodian", "otc"].includes(kind)) p.push(`${at}: kind must be exchange, custodian or otc`);
    if (confidence !== undefined && !["high", "medium", "low"].includes(confidence)) p.push(`${at}: confidence must be high, medium or low`);
  });
  return p;
}
