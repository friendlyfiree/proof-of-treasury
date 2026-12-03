// Validates every file in data/registry/entities/ and flags wallets claimed by more than one entity.
import { existsSync, readdirSync } from "node:fs";
import { readJson } from "./lib/io.ts";
import { type RegistryEntity, validateEntity } from "./lib/registry.ts";

const DIR = "data/registry/entities";
const files = existsSync(DIR) ? readdirSync(DIR).filter((f) => f.endsWith(".json")) : [];
const problems: string[] = [];
const owners = new Map<string, string[]>();
let wallets = 0;

for (const f of files) {
  const id = f.replace(/\.json$/, "");
  const e = readJson<RegistryEntity>(`${DIR}/${f}`)!;
  problems.push(...validateEntity(e, id));
  for (const w of e.wallets ?? []) {
    wallets++;
    owners.set(w.address, [...(owners.get(w.address) ?? []), id]);
  }
}
for (const [addr, ids] of owners) if (ids.length > 1) problems.push(`wallet ${addr} claimed by ${ids.join(", ")}`);

console.log(`Registry: ${files.length} entities, ${wallets} wallets.`);
if (problems.length) {
  console.log(`Problems (${problems.length}):\n- ${problems.join("\n- ")}`);
  process.exitCode = 1;
}
