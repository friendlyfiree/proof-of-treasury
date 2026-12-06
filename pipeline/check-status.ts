// Fails when a step of the last refresh failed, so the workflow run turns red and GitHub sends an email.
import { readJson } from "./lib/io.ts";

const status = readJson<{ failed?: string[]; steps?: Record<string, { error: string | null }> }>("data/status.json");
if (!status) {
  console.error("data/status.json is missing: the refresh did not finish.");
  process.exit(1);
}
if (status.failed?.length) {
  for (const name of status.failed) console.error(`${name}: ${status.steps?.[name]?.error ?? "failed"}`);
  process.exit(1);
}
console.log("Every step of the last refresh succeeded.");
