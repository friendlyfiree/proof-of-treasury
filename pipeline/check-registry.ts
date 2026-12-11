// Validates every file in data/registry/entities/ (Solana), btc/ (Bitcoin) and evm/ (EVM chains)
// and flags wallets claimed by more than one entity. Also validates the private counterparty labels when present.
import { existsSync, readdirSync } from "node:fs";
import { readJson } from "./lib/io.ts";
import { type RegistryEntity, validateEntity } from "./lib/registry.ts";
import { readLabelRows, validateLabels } from "../src/lib/labels.ts";

const DIRS = ["data/registry/entities", "data/registry/btc", "data/registry/evm"];
const files = DIRS.flatMap((d) => (existsSync(d) ? readdirSync(d).filter((f) => f.endsWith(".json")).map((f) => `${d}/${f}`) : []));
const problems: string[] = [];
const owners = new Map<string, string[]>();
let wallets = 0;

for (const path of files) {
  const id = path.split("/").pop()!.replace(/\.json$/, "");
  const e = readJson<RegistryEntity>(path)!;
  problems.push(...validateEntity(e, id));
  for (const w of e.wallets ?? []) {
    wallets++;
    owners.set(w.address, [...(owners.get(w.address) ?? []), path]);
  }
}
for (const [addr, ids] of owners) if (ids.length > 1) problems.push(`wallet ${addr} claimed by ${ids.join(", ")}`);

// private exchange, custodian and OTC labels: valid, and never a fund's own wallet (reported by row, never by address)
const labels = readLabelRows();
problems.push(...validateLabels(labels));
labels.forEach(([address], i) => {
  if (owners.has(address)) problems.push(`label row ${i + 1} is a wallet of ${owners.get(address)!.join(", ")}`);
});

// the "why these addresses" cases: one per registry entity, every link to an explorer or a public source
type Link = { label?: string; url?: string };
type Case = { summary?: string; points?: { text?: string; tx?: string; source?: Link; links?: Link[] }[] };
const cases = readJson<{ cases: Record<string, Case> }>("data/registry/cases.json")?.cases ?? {};
const ids = new Set(files.map((p) => p.split("/").pop()!.replace(/\.json$/, "")));
const EXPLORER = /^https:\/\/(solscan\.io|mempool\.space|etherscan\.io|arbiscan\.io|hyperevmscan\.io|explorer\.avax\.network)\/(p-chain\/|c-chain\/)?(tx|account|address|validators)\/[\w-]+$/;
const MAX_LINES = 10; // the summary and the points: a case stays short
const PRIVATE = /docs\.google|drive\.google/i; // shared documents are not public sources
for (const [id, c] of Object.entries(cases)) {
  if (!ids.has(id)) problems.push(`case ${id}: no registry entity with this id`);
  if (!c.summary?.trim()) problems.push(`case ${id}: no summary`);
  if (!c.points?.length) problems.push(`case ${id}: no points`);
  if ((c.points?.length ?? 0) + 1 > MAX_LINES) problems.push(`case ${id}: more than ${MAX_LINES} lines`);
  for (const [i, p] of (c.points ?? []).entries()) {
    if (!p.text?.trim()) problems.push(`case ${id} point ${i + 1}: no text`);
    if (p.tx && !EXPLORER.test(p.tx)) problems.push(`case ${id} point ${i + 1}: tx is not an explorer link`);
    for (const l of [p.source, ...(p.links ?? [])].filter(Boolean))
      if (!l!.label || !l!.url?.startsWith("https://")) problems.push(`case ${id} point ${i + 1}: a link needs a label and an https url`);
  }
  if (PRIVATE.test(JSON.stringify(c))) problems.push(`case ${id}: links to a private source`);
}

console.log(`Registry: ${files.length} entities, ${wallets} wallets, ${Object.keys(cases).length} cases, ${labels.length} private counterparty labels.`);
if (problems.length) {
  console.log(`Problems (${problems.length}):\n- ${problems.join("\n- ")}`);
  process.exitCode = 1;
}
