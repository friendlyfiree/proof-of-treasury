// Validates every file in data/registry/entities/ (Solana), btc/ (Bitcoin) and evm/ (EVM chains)
// and flags wallets claimed by more than one entity. Also validates the counterparty labels in labels/.
import { existsSync, readdirSync } from "node:fs";
import { readJson } from "./lib/io.ts";
import { type RegistryEntity, validateEntity } from "./lib/registry.ts";
import { readLabelFiles, validateLabels } from "../src/lib/labels.ts";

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

// exchange and custodian labels: valid, unique, and never a fund's own wallet
const labelled = new Map<string, string>();
for (const { file, org } of readLabelFiles()) {
  problems.push(...validateLabels(file, org));
  for (const a of org.addresses ?? []) {
    if (labelled.has(a.address)) problems.push(`label ${a.address} in ${labelled.get(a.address)} and ${file}`);
    labelled.set(a.address, file);
    if (owners.has(a.address)) problems.push(`label ${a.address} in ${file} is a wallet of ${owners.get(a.address)!.join(", ")}`);
  }
}

console.log(`Registry: ${files.length} entities, ${wallets} wallets, ${labelled.size} labeled counterparties.`);
if (problems.length) {
  console.log(`Problems (${problems.length}):\n- ${problems.join("\n- ")}`);
  process.exitCode = 1;
}
