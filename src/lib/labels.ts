import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

// Exchange and custodian addresses on Solana, one file per organization in data/registry/labels/.
// The live feed names a counterparty only when its address is here; everything else is an unlabeled wallet.

export type LabelEvidence = { type: string; note: string; url?: string };
export type LabelAddress = {
  address: string;
  /** what the feed writes, e.g. "Coinbase Prime" */
  label: string;
  /** hot_wallet, deposit, prime, custody, ... */
  role: string;
  status: "manual_verified" | "algorithm_found";
  confidence: "high" | "medium" | "low";
  evidence: LabelEvidence[];
  added: string;
};
export type LabelOrg = { org: string; kind: "exchange" | "custodian"; addresses: LabelAddress[] };
export type Label = { label: string; kind: LabelOrg["kind"]; org: string; confidence: LabelAddress["confidence"] };

export const LABELS_DIR = "data/registry/labels";

export function readLabelFiles(root = process.cwd()): { file: string; org: LabelOrg }[] {
  const dir = join(root, LABELS_DIR);
  if (!existsSync(dir)) return [];
  return readdirSync(dir)
    .filter((f) => f.endsWith(".json"))
    .map((f) => ({ file: `${LABELS_DIR}/${f}`, org: JSON.parse(readFileSync(join(dir, f), "utf8")) as LabelOrg }));
}

/** address -> label, for every address in the registry */
export function labelIndex(root?: string): Record<string, Label> {
  const out: Record<string, Label> = {};
  for (const { org } of readLabelFiles(root)) for (const a of org.addresses ?? []) out[a.address] = { label: a.label, kind: org.kind, org: org.org, confidence: a.confidence };
  return out;
}

const BASE58 = /^[1-9A-HJ-NP-Za-km-z]{32,44}$/;

export function validateLabels(file: string, o: LabelOrg): string[] {
  const p: string[] = [];
  if (!o.org) p.push(`${file}: org missing`);
  if (o.kind !== "exchange" && o.kind !== "custodian") p.push(`${file}: kind must be exchange or custodian`);
  for (const a of o.addresses ?? []) {
    const at = `${file} ${a.address}`;
    if (!BASE58.test(a.address ?? "")) p.push(`${at}: not a Solana address`);
    if (!a.label) p.push(`${at}: label missing`);
    if (!a.role) p.push(`${at}: role missing`);
    if (a.status !== "manual_verified" && a.status !== "algorithm_found") p.push(`${at}: status must be manual_verified or algorithm_found`);
    if (!["high", "medium", "low"].includes(a.confidence)) p.push(`${at}: confidence must be high, medium or low`);
    if (!a.evidence?.length || a.evidence.some((e) => !e.type || !e.note)) p.push(`${at}: needs evidence, each with a type and a note`);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(a.added ?? "")) p.push(`${at}: added must be a date`);
  }
  return p;
}
