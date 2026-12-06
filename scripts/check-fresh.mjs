// npm run check:fresh
//
// Fails when the data a site was built from is more than 30 hours old: BASE=https://... (default the local
// site on port 3000). Reads /status.json. A source that is stale on its own is listed but does not fail the
// check: the site shows a notice for it, and the refresh that failed already turned red.

const MAX_H = 30;
const base = (process.env.BASE ?? "http://localhost:3000").replace(/\/$/, "");
const hours = (iso) => (Date.now() - Date.parse(iso)) / 3_600_000;

async function fresh() {
  const res = await fetch(`${base}/status.json`, { cache: "no-store", signal: AbortSignal.timeout(30_000) }).catch((e) => e);
  if (!(res instanceof Response) || !res.ok) {
    console.error(`${base}/status.json: ${res instanceof Response ? `HTTP ${res.status}` : res.message}`);
    return false;
  }
  const { built_at, sources, refresh } = await res.json();
  const known = sources.filter((s) => s.at);
  const newest = known.map((s) => s.at).sort().at(-1);
  if (!newest) {
    console.error(`${base}: no source has a time`);
    return false;
  }
  console.log(`${base}: built ${built_at}, newest data ${newest} (${hours(newest).toFixed(1)} h old)`);
  for (const s of known) if (hours(s.at) > MAX_H) console.log(`  stale on its own: ${s.label}, last good run ${s.at}`);
  if (refresh?.failed?.length) console.log(`  the last refresh had failed steps: ${refresh.failed.join(", ")}`);
  if (hours(newest) > MAX_H) {
    console.error(`The deployed data is more than ${MAX_H} h old.`);
    return false;
  }
  return true;
}

// exitCode, not process.exit(): exiting with a socket still open can abort Node on Windows
process.exitCode = (await fresh()) ? 0 : 1;
