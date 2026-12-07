import "server-only";
import file from "../../../data/onchain/validators.json";

// The validators the funds stake with, bundled into the API routes at build time (data/onchain/validators.json).
type Entry = { name: string | null; identity?: string };
const all = (file as { validators: Record<string, Entry> }).validators;

/** Node identity to vote account and name: the identity is the key that leads slots and makes blocks. */
export const FUND_VALIDATORS: Record<string, { vote: string; name: string | null }> = Object.fromEntries(
  Object.entries(all).flatMap(([vote, v]) => (v.identity ? [[v.identity, { vote, name: v.name }]] : [])),
);
