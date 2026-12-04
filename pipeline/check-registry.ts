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

console.log(`Registry: ${files.length} entities, ${wallets} wallets, ${labels.length} private counterparty labels.`);
if (problems.length) {
  console.log(`Problems (${problems.length}):\n- ${problems.join("\n- ")}`);
  process.exitCode = 1;
}
