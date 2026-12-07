import { writeFileSync } from "node:fs";

// Short facts a step reports for data/status.json, such as readings that differ or a part skipped on a Demo key.
// The refresh runner (pipeline/run-all.ts) passes the file and copies the notes into the step's status. No URLs, no keys.
const file = process.env.POT_STEP_NOTES_FILE;
const notes: Record<string, unknown> = {};
if (file) process.on("exit", () => Object.keys(notes).length && writeFileSync(file, JSON.stringify(notes)));

export function stepNote(key: string, value: unknown): void {
  notes[key] = value;
}
