// A control for the daily flow check: the 8 December 2026 US flows tested against every traced fund's transfers, not
// only the fund's own. Each fund's flow should be found at its own addresses and not at the others'.
// It reads the inputs as they were committed at REVISION (git archive into a temporary folder), checks their SHA-256,
// and runs the project's own pipeline/lib/flow-check.ts on them, one cell at a time. No network, no keys, no writes.
// Run from the repository root: node scripts/flow-control.mjs [--json]
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import assert from "node:assert/strict";

const REVISION = "ea304895494f210faf875df33a935f84e58b3561";
const HASHES = {
  "data/onchain/transfers.json": "3b89261b2f216e68f112d3255f23afad031fdd15ff0729e882064c67183ba5a8",
  "data/market/history/etf-market.json": "fed6a427da5dc7dc538bba7d78374a06a5ce6d3e75b63b6a5a014b51e63a1762",
  "data/coingecko/hourly.json": "c9dd7654700e534b442c6ebeb12a9419f86b29f9a4aa2e86334c6b54306989f9",
  "pipeline/lib/flow-check.ts": "5a331119cd8bf43b9d738b6ec63feedaa3b14f5f93b41c20938ccb16ca275c28",
  "src/lib/flow-window.ts": "3f6269a55f8cb1fd4304d6ed0a8eef2513f7c4e3ab17125c53b638bb50b0fc30",
};
const DAY = "2026-12-08";
const NOW = Date.parse("2026-12-14T12:00:00Z");

try {
  execFileSync("git", ["cat-file", "-e", `${REVISION}^{tree}`], { stdio: "ignore" });
} catch {
  console.error(`flow-control needs full git history to read ${REVISION.slice(0, 7)}: run git fetch --unshallow (a ZIP download has no history; use git clone).`);
  process.exit(1);
}

const dir = mkdtempSync(join(tmpdir(), "flow-control-"));
try {
  const tar = execFileSync("git", ["archive", REVISION, ...Object.keys(HASHES)], { maxBuffer: 1 << 30 });
  execFileSync("tar", ["-xf", "-"], { input: tar, cwd: dir });
  const data = {};
  for (const [path, digest] of Object.entries(HASHES)) {
    const text = readFileSync(join(dir, path), "utf8").replaceAll("\r\n", "\n");
    assert.equal(createHash("sha256").update(text).digest("hex"), digest, `unexpected contents of ${path} at ${REVISION}`);
    if (path.endsWith(".json")) data[path] = JSON.parse(text);
  }
  const { checkFlows, MIN_FLOW_USD, TOLERANCE, windowEnd } = await import(pathToFileURL(join(dir, "pipeline/lib/flow-check.ts")).href);

  // December: New York is on standard time, so the 4 pm close is 21:00 UTC
  const closeAt = (d) => Date.parse(`${d}T21:00:00Z`);
  const prices = data["data/coingecko/hourly.json"].prices.solana;
  const closeOn = (d) => {
    const rows = prices.filter(([s]) => Math.abs(s * 1000 - closeAt(d)) <= 1_800_000);
    assert.equal(rows.length, 1, `one Coingecko price near the close of ${d}`);
    return rows[0][1];
  };
  const ledger = data["data/onchain/transfers.json"];
  const transfers = ledger.events.filter((t) => t.chain === "solana" && t.coin === "solana");
  const days = data["data/market/history/etf-market.json"].days;
  const idOf = {};
  for (const [key, meta] of Object.entries(ledger.entities)) {
    if (!key.startsWith("solana:") || meta.kind !== "etf" || key.endsWith("-eu") || !(meta.ticker in days[DAY])) continue;
    assert.ok(!(meta.ticker in idOf), `one fund per ticker: ${meta.ticker}`);
    idOf[meta.ticker] = key.slice("solana:".length);
  }
  const reported = Object.keys(days[DAY]).filter((t) => Math.abs(days[DAY][t]?.flow ?? 0) >= MIN_FLOW_USD).sort();
  const funds = reported.filter((t) => t in idOf);
  const untraced = reported.filter((t) => !(t in idOf));

  const options = { transfers, addressesSince: {}, closeOn, closeAt, now: NOW };
  const cells = [];
  for (const flow of funds) {
    for (const ledgerOf of funds) {
      // every cell on its own: a transfer used in one cell stays free for the others
      const id = idOf[ledgerOf];
      const [r] = checkFlows({ ...options, days: { [DAY]: { [flow]: days[DAY][flow] } }, idOf: { [flow]: id } });
      const candidates = transfers.filter(
        (t) => t.id === id && t.type === (r.flow_usd > 0 ? "IN" : "OUT") && t.time > closeAt(DAY) && t.time <= windowEnd(DAY),
      );
      cells.push({
        flow,
        ledger: ledgerOf,
        own: flow === ledgerOf,
        expected_sol: r.expected_sol,
        observed_sol: r.observed_sol,
        diff_pct: r.diff === null ? null : r.diff * 100,
        matched: r.status === "matched",
        candidates: candidates.length,
        txs: r.txs.map((t) => ({ tx: t.tx, time: new Date(t.time).toISOString(), sol: t.sol })),
      });
    }
  }
  const sum = (rows) => ({ pairs: rows.length, matched: rows.filter((c) => c.matched).length });
  const own = sum(cells.filter((c) => c.own));
  const other = sum(cells.filter((c) => !c.own));
  const out = {
    revision: REVISION,
    day: DAY,
    close_usd: closeOn(DAY),
    min_flow_usd: MIN_FLOW_USD,
    tolerance: TOLERANCE,
    window_end: new Date(windowEnd(DAY)).toISOString(),
    untraced,
    own_fund: own,
    other_funds: other,
    cells,
    note: "One day, run after the outcomes were known. The cells share the same day and transfers, so they are not independent trials and give no error rate.",
  };
  if (process.argv.includes("--json")) console.log(JSON.stringify(out, null, 2));
  else {
    console.log(`${DAY}: close ${out.close_usd} USD per SOL, untraced ${untraced.join(", ") || "none"}`);
    console.table(cells.map((c) => ({ flow: c.flow, ledger: c.ledger, candidates: c.candidates, diff_pct: c.diff_pct?.toFixed(3) ?? "", matched: c.matched })));
    console.log(`Own fund: ${own.matched} of ${own.pairs} matched. Other funds: ${other.matched} of ${other.pairs} matched.`);
    console.log(out.note);
  }
} finally {
  rmSync(dir, { recursive: true, force: true });
}
