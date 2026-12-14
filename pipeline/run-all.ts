// The daily refresh, step by step. Each step runs in its own process with a time limit. A step that
// fails, runs out of time or fails its sanity check leaves the files it changed as they were, and the
// run goes on with the next step. data/status.json records each step's result, its data snapshot time
// and which Solana RPC served it. `npm run check:status` fails when a step of the last run failed.
//
//   node pipeline/run-all.ts                    every step
//   node pipeline/run-all.ts fetch:etfs ...     only these steps
//   POT_FAIL_STEP=fetch:etfs                    treat a step as failed after it ran, to test the restore
import { spawn } from "node:child_process";
import { copyFileSync, cpSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, relative, sep } from "node:path";
import { rpcSource } from "./lib/env.ts";
import { readJson, writeJson } from "./lib/io.ts";

type Read = <T = any>(path: string) => T | undefined;
type Step = { name: string; file: string; minutes: number; out?: string; gate?: (before: Read, after: Read) => string | null };

const DAY = 86_400_000;
const STATUS = "data/status.json";
const WATCH = ["data", "public/logos"];
const BUDGET_MS = Number(process.env.POT_RUN_BUDGET_MIN || 80) * 60_000;
const FORCE_FAIL = new Set((process.env.POT_FAIL_STEP ?? "").split(",").map((s) => s.trim()).filter(Boolean));

const sum = (xs: number[]) => xs.reduce((a, b) => a + b, 0);
const ageDays = (ms: number) => (Date.now() - ms) / DAY;
const fresh = (label: string, ms: number | undefined) =>
  !ms ? `no ${label}` : ageDays(ms) > 2 ? `${label} is ${ageDays(ms).toFixed(1)} days old` : null;
const totalSol = (r: Read) => sum((r<{ entities?: { total_sol: number }[] }>("data/onchain/summary.json")?.entities ?? []).map((e) => e.total_sol));

/** On-chain total moved more than 25% a day since the last snapshot, net of the IN and OUT flows seen since then. */
function totalGate(before: Read, after: Read): string | null {
  const t0 = totalSol(before);
  const t1 = totalSol(after);
  if (!t0) return null;
  if (!t1) return "on-chain total is zero";
  const at0 = Date.parse(before<{ fetched_at: string }>("data/onchain/summary.json")?.fetched_at ?? "") || 0;
  const events = before<{ events: { time: number; type: string; sol: number }[] }>("data/onchain/flows.json")?.events ?? [];
  const flows = sum(events.filter((e) => e.time > at0).map((e) => (e.type === "IN" ? e.sol : e.type === "OUT" ? -e.sol : 0)));
  const unexplained = Math.abs(t1 - t0 - flows);
  const allowed = 0.25 * Math.max(1, ageDays(at0)) * t0;
  return unexplained > allowed ? `on-chain total moved ${((100 * (t1 - t0)) / t0).toFixed(1)}% without matching flows` : null;
}

const STEPS: Step[] = [
  { name: "check:registry", file: "check-registry.ts", minutes: 2 },
  {
    name: "fetch:coingecko", file: "fetch-coingecko.ts", minutes: 10, out: "data/coingecko/treasury-solana.json",
    gate: (_, a) =>
      (a<{ companies?: unknown[] }>("data/coingecko/treasury-solana.json")?.companies?.length ? null : "Coingecko company list is empty") ??
      fresh("daily SOL price", Date.parse(a<{ prices?: [string, number][] }>("data/coingecko/sol-price-daily.json")?.prices?.at(-1)?.[0] ?? "")),
  },
  { name: "fetch:mnav", file: "fetch-mnav.ts", minutes: 10, out: "data/coingecko/mnav.json" },
  { name: "fetch:supply", file: "fetch-supply.ts", minutes: 2, out: "data/coingecko/supply.json" },
  { name: "fetch:news", file: "fetch-news.ts", minutes: 5, out: "data/coingecko/news.json" },
  { name: "check:news", file: "check-news.ts", minutes: 1 },
  { name: "fetch:rwa", file: "fetch-rwa.ts", minutes: 2, out: "data/coingecko/rwa.json" },
  { name: "fetch:logos", file: "fetch-logos.ts", minutes: 5, out: "data/logos.json" },
  { name: "fetch:purchases", file: "fetch-purchases.ts", minutes: 10, out: "data/coingecko/purchases.json" },
  { name: "fetch:etps", file: "fetch-etps.ts", minutes: 5, out: "data/etf/crosschain-issuer.json" },
  {
    name: "fetch:etfs", file: "fetch-etfs.ts", minutes: 5, out: "data/etf/holdings.json",
    gate: (b, a) => {
      const n0 = b<{ funds?: unknown[] }>("data/etf/holdings.json")?.funds?.length ?? 0;
      const n1 = a<{ funds?: unknown[] }>("data/etf/holdings.json")?.funds?.length ?? 0;
      return n1 < n0 ? `ETF list shrank from ${n0} to ${n1}` : null;
    },
  },
  { name: "fetch:market", file: "fetch-market.ts", minutes: 6, out: "data/market/etf-market.json" },
  { name: "fetch:onchain", file: "fetch-onchain.ts", minutes: 24, out: "data/onchain/summary.json", gate: totalGate },
  { name: "fetch:lst-holders", file: "fetch-lst-holders.ts", minutes: 2, out: "data/coingecko/lst-holders.json" },
  { name: "fetch:arrivals", file: "fetch-arrivals.ts", minutes: 20, out: "data/onchain/arrivals.json" },
  { name: "derive:underwater", file: "derive-underwater.ts", minutes: 2, out: "data/derived/underwater.json" },
  { name: "fetch:btc", file: "fetch-btc.ts", minutes: 10, out: "data/onchain/btc.json" },
  { name: "fetch:evm", file: "fetch-evm.ts", minutes: 12, out: "data/onchain/evm.json" },
  { name: "fetch:flows", file: "fetch-flows.ts", minutes: 25, out: "data/onchain/flows.json" },
  { name: "fetch:cg-transfers", file: "fetch-cg-transfers.ts", minutes: 8, out: "data/coingecko/transfers.json" },
  { name: "label:counterparties", file: "label-counterparties.ts", minutes: 10, out: "data/onchain/forwards.json" },
  {
    name: "fetch:hourly", file: "fetch-hourly.ts", minutes: 5, out: "data/coingecko/hourly.json",
    gate: (_, a) => fresh("hourly SOL price", 1000 * (a<{ prices?: { solana?: [number, number][] } }>("data/coingecko/hourly.json")?.prices?.solana?.at(-1)?.[0] ?? 0)),
  },
  { name: "fetch:transfers", file: "fetch-transfers.ts", minutes: 20, out: "data/onchain/transfers.json" },
  { name: "derive:flow-check", file: "derive-flow-check.ts", minutes: 2, out: "data/derived/flow-check.json" },
  {
    name: "fetch:validators", file: "fetch-validators.ts", minutes: 10, out: "data/onchain/validators.json",
    gate: (_, a) => {
      const n = Object.keys(a<{ validators?: object }>("data/onchain/validators.json")?.validators ?? {}).length;
      return n < 20 ? `only ${n} validators` : null;
    },
  },
  { name: "fetch:rewards", file: "fetch-rewards.ts", minutes: 5, out: "data/onchain/rewards.json" },
  { name: "check:periods", file: "check-periods.ts", minutes: 2 },
];

// Files under data/ and public/logos, as paths relative to `root` with forward slashes.
function tree(root: string): Set<string> {
  const out = new Set<string>();
  const walk = (dir: string) => {
    if (!existsSync(dir)) return;
    for (const e of readdirSync(dir, { withFileTypes: true })) {
      const p = join(dir, e.name);
      if (e.isDirectory()) walk(p);
      else out.add(relative(root, p).split(sep).join("/"));
    }
  };
  for (const d of WATCH) walk(join(root, d));
  out.delete(STATUS);
  return out;
}

function diff(saved: string): { changed: string[]; added: string[]; removed: string[] } {
  const before = tree(saved);
  const after = tree(".");
  return {
    changed: [...after].filter((f) => before.has(f) && !readFileSync(f).equals(readFileSync(join(saved, f)))),
    added: [...after].filter((f) => !before.has(f)),
    removed: [...before].filter((f) => !after.has(f)),
  };
}

function restore(saved: string, d: ReturnType<typeof diff>): void {
  for (const f of d.added) rmSync(f, { force: true });
  for (const f of [...d.changed, ...d.removed]) {
    mkdirSync(dirname(f), { recursive: true });
    copyFileSync(join(saved, f), f);
  }
}

// Error text for status.json: the error line from the step's output, without URLs or keys.
function errorLine(stderr: string): string {
  const lines = stderr.split(/\r?\n/).map((l) => l.trim()).filter((l) => l && !l.startsWith("at ") && !l.startsWith("Node.js v"));
  const line = [...lines].reverse().find((l) => /^[A-Za-z]*Error\b/.test(l)) ?? lines.at(-1) ?? "exited with an error";
  return line
    .replace(/https?:\/\/\S+/g, "<url>")
    .replace(/(api[-_]?key|key|token)=[^&\s"]+/gi, "$1=<hidden>")
    .replace(/\b[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\b/gi, "<hidden>")
    .replace(/\b(CG-|alch_|vcp_)[A-Za-z0-9_-]+/g, "<hidden>")
    .slice(0, 300);
}

function run(step: Step, limitMs: number, usageFile: string): Promise<{ code: number | null; timedOut: boolean; stderr: string }> {
  return new Promise((resolve) => {
    const child = spawn(process.execPath, [`pipeline/${step.file}`], { stdio: ["ignore", "inherit", "pipe"], env: { ...process.env, POT_RPC_USAGE_FILE: usageFile, POT_STEP_NOTES_FILE: usageFile.replace(/\.rpc\.json$/, ".notes.json") } });
    let stderr = "";
    let timedOut = false;
    child.stderr.on("data", (d: Buffer) => {
      process.stderr.write(d);
      stderr = (stderr + d.toString()).slice(-8000);
    });
    const timer = setTimeout(() => {
      timedOut = true;
      child.kill();
      setTimeout(() => child.kill("SIGKILL"), 10_000).unref();
    }, limitMs);
    child.on("error", (err) => (stderr += `\n${err.message}`));
    child.on("close", (code) => {
      clearTimeout(timer);
      resolve({ code, timedOut, stderr });
    });
  });
}

type StepStatus = { ok: boolean; last_run_at: string; last_ok_at: string | null; duration_s: number; error: string | null; snapshot: string | null; rpc?: Record<string, number>; notes?: Record<string, unknown> };
type Status = { note: string; started_at: string; finished_at: string; failed: string[]; rpc_source: "configured" | "public"; rpc: Record<string, number>; steps: Record<string, StepStatus> };

const only = process.argv.slice(2);
const unknown = only.filter((n) => !STEPS.some((s) => s.name === n));
if (unknown.length) throw new Error(`Unknown step: ${unknown.join(", ")}`);
const steps = only.length ? STEPS.filter((s) => only.includes(s.name)) : STEPS;

const previous = readJson<Status>(STATUS);
const status: Status = {
  note: "Result of each refresh step. A failed step keeps its previous data; last_ok_at is when it last succeeded.",
  started_at: new Date().toISOString(),
  finished_at: "",
  failed: [],
  rpc_source: rpcSource(),
  rpc: {},
  steps: { ...previous?.steps },
};
const work = mkdtempSync(join(tmpdir(), "pot-refresh-"));
const deadline = Date.now() + BUDGET_MS;

for (const step of steps) {
  const startedAt = new Date();
  const saved = join(work, "saved");
  const usageFile = join(work, `${step.name.replace(":", "-")}.rpc.json`);
  rmSync(saved, { recursive: true, force: true });
  for (const d of WATCH) if (existsSync(d)) cpSync(d, join(saved, d), { recursive: true });

  const left = deadline - Date.now();
  console.log(`\n=== ${step.name}`);
  const r = left > 0 ? await run(step, Math.min(step.minutes * 60_000, left), usageFile) : { code: null, timedOut: true, stderr: "" };
  const d = diff(saved);
  const readAfter: Read = <T,>(p: string) => readJson<T>(p);
  const readBefore: Read = <T,>(p: string) => readJson<T>(join(saved, p));

  let error: string | null = null;
  if (left <= 0) error = "not run: the refresh used up its time budget";
  else if (r.timedOut) error = `stopped after ${Math.round(Math.min(step.minutes * 60_000, left) / 60_000)} min`;
  else if (r.code !== 0) error = errorLine(r.stderr);
  else if (FORCE_FAIL.has(step.name)) error = "forced failure (POT_FAIL_STEP)";
  else {
    const nan = [...d.changed, ...d.added].find((f) => f.endsWith(".json") && /\bNaN\b/.test(readFileSync(f, "utf8")));
    error = nan ? `NaN in ${nan}` : step.gate ? step.gate(readBefore, readAfter) : null;
  }
  if (error) restore(saved, d);

  const rpc = readJson<Record<string, number>>(usageFile);
  const notes = readJson<Record<string, unknown>>(usageFile.replace(/\.rpc\.json$/, ".notes.json"));
  for (const [k, n] of Object.entries(rpc ?? {})) status.rpc[k] = (status.rpc[k] ?? 0) + n;
  const out = step.out ? readJson<{ fetched_at?: string; updated_at?: string }>(step.out) : undefined;
  const last = status.steps[step.name];
  status.steps[step.name] = {
    ok: !error,
    last_run_at: startedAt.toISOString(),
    last_ok_at: error ? (last?.last_ok_at ?? null) : startedAt.toISOString(),
    duration_s: Math.round((Date.now() - startedAt.getTime()) / 1000),
    error,
    snapshot: out?.fetched_at ?? out?.updated_at ?? null,
    ...(rpc && Object.keys(rpc).length ? { rpc } : {}),
    ...(notes ? { notes } : {}),
  };
  if (error) {
    status.failed.push(step.name);
    console.log(`=== ${step.name} FAILED: ${error}. ${d.changed.length + d.added.length + d.removed.length} files kept as they were.`);
  }
}

rmSync(work, { recursive: true, force: true });
status.finished_at = new Date().toISOString();
writeJson(STATUS, status);
console.log(`\nRefresh finished: ${steps.length - status.failed.length} of ${steps.length} steps ok${status.failed.length ? `, failed: ${status.failed.join(", ")}` : ""}. RPC: ${JSON.stringify(status.rpc)}`);
