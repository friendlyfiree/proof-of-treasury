// npm run check:site
//
// Run after `npm run build`. Starts the built site on a spare port (or checks BASE=http://... if given),
// visits every internal page at 1440 and 390 px wide and fails on:
//   HTTP errors and broken internal links (including #anchors), console and page errors,
//   NaN / undefined / null / Infinity, a plural after 1 or an unexpected character in the text, horizontal overflow,
//   visible text under 12 px, images without alt, links and buttons without a name,
//   focus that cannot be seen, a figure that reads differently on two pages (data-num), and the keyboard shortcuts. JSON routes the pages link to
//   must answer with JSON.
// With --lighthouse it also runs Lighthouse on the main pages: performance 90+ (a page under it runs four more times and is judged
// on the median of five, as runs on a shared CI runner are noisy) and accessibility 95+.

import { spawn, spawnSync } from "node:child_process";
import { appendFileSync } from "node:fs";
import { createRequire } from "node:module";
import { chromium } from "playwright-core";

const require = createRequire(import.meta.url);
const PORT = 3100;
const START = ["/", "/etfs", "/treasuries", "/staking", "/methodology"];
const WIDTHS = [
  { tag: "1440", width: 1440, height: 900 },
  { tag: "390", width: 390, height: 844 },
];
const MIN_FONT = 12;
// characters the site never prints, as escapes: U+2212 (signs are plain + and -) and U+FFFD, the mark of an encoding error
const STRAY = ["\u2014", "\u2212", "\uFFFD"];
const LIGHTHOUSE = ["/", "/etfs", "/treasuries", "/staking", "/entity/21shares-asol", "/receipt/21shares-asol"];

const problems = [];
const scores = [];
const fail = (page, what) => problems.push(`${page}  ${what}`);

let server = null;
let base = process.env.BASE?.replace(/\/$/, "");
if (!base) {
  base = `http://localhost:${PORT}`;
  server = spawn(process.execPath, [require.resolve("next/dist/bin/next"), "start", "-p", String(PORT)], { stdio: "ignore" });
  for (let i = 0; ; i++) {
    const ok = await fetch(base).then((r) => r.ok).catch(() => false);
    if (ok) break;
    if (i > 60) throw new Error("next start did not answer; run npm run build first");
    await new Promise((r) => setTimeout(r, 500));
  }
}

const browser = await chromium.launch({ channel: "chrome" }).catch(() => chromium.launch());
const seen = new Set();
const queue = [...START];
const apis = new Set(); // JSON routes linked from pages: checked for an answer, not as pages
const anchors = []; // [from, path, id]
const ids = new Map(); // path -> Set of element ids
const nums = new Map(); // key -> Map(value -> [pages])

// a figure from a data-num element: "10 of 13" or the first number with its unit
const figure = (s) => (s.match(/\d[\d,]*\s+of\s+\d+/) ?? s.match(/-?\$?[\d,]*\.?\d+[%KMBx]?/))?.[0] ?? s;

for (const vp of WIDTHS) {
  const ctx = await browser.newContext({ viewport: { width: vp.width, height: vp.height }, reducedMotion: "reduce" });
  const page = await ctx.newPage();
  let errors = [];
  page.on("console", (m) => m.type() === "error" && errors.push(m.text().slice(0, 140)));
  page.on("pageerror", (e) => errors.push(String(e).slice(0, 140)));
  const list = vp.tag === "1440" ? queue : [...seen];
  for (let i = 0; i < list.length; i++) {
    const path = list[i];
    if (vp.tag === "1440") {
      if (seen.has(path)) continue;
      seen.add(path);
    }
    errors = [];
    const res = await page.goto(base + path, { waitUntil: "load", timeout: 60_000 }).catch(() => null);
    await page.waitForTimeout(700);
    const where = `${path} @${vp.tag}`;
    if (!res || res.status() >= 400) {
      fail(where, `HTTP ${res?.status() ?? "no response"}`);
      continue;
    }
    for (const e of errors) fail(where, `console: ${e}`);

    const r = await page.evaluate(({ min, stray }) => {
      const out = { bad: [], plural: [], stray: [], overflow: 0, small: [], noAlt: 0, unnamed: [], links: [], ids: [], nums: [] };
      const text = document.body.innerText;
      out.bad = [...new Set(text.match(/\b(NaN|undefined|Infinity|null)\b/g) ?? [])];
      // a count of one with a plural noun, such as "1 transfers" (innerText is upper case where CSS makes it so)
      out.plural = [...new Set(text.match(/(?<![\d.,$+-])\b1 (wallets|addresses|transfers|holders|companies|funds|ETFs|accounts|validators|trades|transactions|filings|coins|epochs|days|hours|blocks|slots|purchases|figures|endpoints|methods)\b/gi) ?? [])];
      out.stray = stray.filter((c) => text.includes(c)).map((c) => `U+${c.codePointAt(0).toString(16).toUpperCase()}`);
      out.overflow = document.documentElement.scrollWidth - document.documentElement.clientWidth;
      const walk = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
      while (walk.nextNode()) {
        const el = walk.currentNode.parentElement;
        if (!el || !walk.currentNode.textContent.trim()) continue;
        const box = el.getBoundingClientRect();
        if (box.width <= 1 || box.height <= 1) continue; // screen-reader only
        if (el.closest('[aria-hidden="true"]')) continue; // decorative, such as a logo's initial
        const cs = getComputedStyle(el);
        if (cs.visibility === "hidden" || cs.display === "none") continue;
        let size = parseFloat(cs.fontSize);
        if (el instanceof SVGElement) {
          const m = el.getScreenCTM();
          if (m) size *= Math.hypot(m.a, m.b);
        }
        if (size < min - 0.5) out.small.push(`${size.toFixed(1)}px "${walk.currentNode.textContent.trim().slice(0, 30)}"`);
      }
      out.noAlt = document.querySelectorAll("img:not([alt])").length;
      for (const el of document.querySelectorAll("a, button")) {
        const name = (el.textContent ?? "").trim() || el.getAttribute("aria-label") || el.getAttribute("title") || el.querySelector("img[alt]")?.getAttribute("alt");
        if (!name) out.unnamed.push(el.outerHTML.slice(0, 80));
      }
      for (const a of document.querySelectorAll('a[href^="/"]')) out.links.push(a.getAttribute("href"));
      out.ids = [...document.querySelectorAll("[id]")].map((e) => e.id);
      out.nums = [...document.querySelectorAll("[data-num]")].map((e) => [e.getAttribute("data-num"), (e.textContent ?? "").replace(/\s+/g, " ").trim()]);
      return out;
    }, { min: MIN_FONT, stray: STRAY });

    if (r.bad.length) fail(where, `text shows ${r.bad.join(", ")}`);
    if (r.plural.length) fail(where, `plural after 1: ${r.plural.join(", ")}`);
    if (r.stray.length) fail(where, `unexpected character ${r.stray.join(", ")}`);
    if (r.overflow > 0) fail(where, `overflows by ${r.overflow}px`);
    if (r.small.length) fail(where, `text under ${MIN_FONT}px: ${r.small.slice(0, 3).join("; ")}${r.small.length > 3 ? ` (+${r.small.length - 3})` : ""}`);
    if (r.noAlt) fail(where, `${r.noAlt} images without alt`);
    if (r.unnamed.length) fail(where, `links or buttons without a name: ${r.unnamed.slice(0, 2).join(" | ")}`);

    if (vp.tag === "1440") {
      ids.set(path, new Set(r.ids));
      for (const href of r.links) {
        const [p, hash] = href.split("#");
        const clean = (p || path).split("?")[0];
        if (/\/opengraph-image$|\.[a-z0-9]+$/i.test(clean)) continue; // share cards and files, not pages
        if (clean.startsWith("/api/")) {
          apis.add(clean);
          continue;
        }
        if (!seen.has(clean) && !queue.includes(clean)) queue.push(clean);
        if (hash) anchors.push([path, clean, hash]);
      }
      for (const [key, raw] of r.nums) {
        const v = figure(raw);
        if (!nums.has(key)) nums.set(key, new Map());
        const m = nums.get(key);
        m.set(v, [...(m.get(v) ?? []), path]);
      }
    }
  }

  // keyboard: the first stops on the home page show a visible focus ring
  if (vp.tag === "1440") {
    await page.goto(base + "/", { waitUntil: "load" });
    for (let i = 0; i < 8; i++) {
      await page.keyboard.press("Tab");
      const f = await page.evaluate(() => {
        const el = document.activeElement;
        if (!el || el === document.body) return null;
        const cs = getComputedStyle(el);
        const ring = (cs.outlineStyle !== "none" && parseFloat(cs.outlineWidth) > 0) || cs.boxShadow !== "none";
        return { ring, what: el.outerHTML.slice(0, 70) };
      });
      if (f && !f.ring) fail("/ @keyboard", `focus not visible on ${f.what}`);
    }
  }
  await ctx.close();
}

for (const [from, path, id] of anchors) {
  if (ids.has(path) && !ids.get(path).has(id)) fail(from, `link to ${path}#${id}: no such anchor`);
}
for (const [key, values] of nums) {
  if (values.size > 1) fail("(across pages)", `${key} reads ${[...values].map(([v, p]) => `${v} on ${[...new Set(p)].join(", ")}`).join(" but ")}`);
}

const notFound = await fetch(`${base}/this-page-does-not-exist`).then((r) => r.status);
if (notFound !== 404) fail("/this-page-does-not-exist", `HTTP ${notFound}, expected 404`);
for (const p of apis) {
  const res = await fetch(`${base}${p}`).catch(() => null);
  const json = res?.ok ? await res.json().then(() => true, () => false) : false;
  if (!json) fail(p, res?.ok ? "answers, but not with JSON" : `HTTP ${res?.status ?? "no response"}`);
}

// Keys: F4 and 2 open sections, "v a l Enter" on /etfs rings its VAL panel, with KEYS off 3, v and / do nothing while F3
// still works, and no key fires while typing in the command line.
{
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, reducedMotion: "reduce" });
  const page = await ctx.newPage();
  const where = "/ @keys";
  const at = (p) => new URL(page.url()).pathname === p;
  const opened = (p, what) => page.waitForURL((u) => u.pathname === p, { timeout: 8_000 }).catch(() => fail(where, `${what} did not open ${p}`));
  await page.goto(`${base}/`, { waitUntil: "load" });
  await page.keyboard.press("F4");
  await opened("/staking", "F4");
  await page.keyboard.press("2");
  await opened("/etfs", "2");
  await page.waitForTimeout(300);
  await page.keyboard.type("val");
  await page.keyboard.press("Enter");
  const rang = await page.waitForSelector('section[data-code="VAL"].ring-once', { timeout: 5_000 }).then(() => true, () => false);
  if (!rang || !at("/etfs")) fail(where, '"val" and Enter on /etfs did not ring its VAL panel');
  // ? opens the HELP screen and Esc closes it; the KEYS chip opens it too, and its switch turns the single keys off
  const help = page.getByRole("dialog", { name: /keys and commands/i });
  const keys = async () => {
    await page.getByRole("button", { name: /^KEYS/ }).click();
    await help.getByRole("button", { name: /^KEYS/ }).click();
    await page.keyboard.press("Escape");
  };
  await page.keyboard.press("?");
  await help.waitFor({ timeout: 3_000 }).catch(() => fail(where, "? did not open the HELP screen"));
  await page.keyboard.press("Escape");
  await help.waitFor({ state: "detached", timeout: 3_000 }).catch(() => fail(where, "Esc did not close the HELP screen"));
  await keys();
  for (const key of ["3", "v", "/", "?"]) await page.keyboard.press(key);
  await page.waitForTimeout(500);
  const role = await page.evaluate(() => document.activeElement?.getAttribute("role"));
  if (!at("/etfs") || role === "combobox" || (await help.count())) fail(where, "with KEYS off, 3, v, / or ? still did something");
  await page.keyboard.press("F3");
  await opened("/treasuries", "F3 with KEYS off");
  await keys();
  await page.getByRole("combobox", { name: /ticker or command/i }).click();
  await page.keyboard.press("2");
  await page.keyboard.press("F1");
  await page.waitForTimeout(500);
  if (!at("/treasuries")) fail(where, "a key fired while typing in the command line");
  await ctx.close();
}

await browser.close();

if (process.argv.includes("--lighthouse")) {
  const audit = (path) => {
    const run = spawnSync("npx", ["--yes", "lighthouse@12", base + path, "--only-categories=performance,accessibility", "--output=json", "--quiet", "--chrome-flags=--headless=new"], {
      encoding: "utf8",
      shell: process.platform === "win32",
      maxBuffer: 64 * 1024 * 1024,
    });
    const json = run.stdout ? JSON.parse(run.stdout.slice(run.stdout.indexOf("{"))) : null;
    const a = json?.audits ?? {};
    const show = (id) => a[id]?.displayValue ?? "--";
    // which element set LCP, and when it painted without throttling: a late repaint shows up here
    const node = a["largest-contentful-paint-element"]?.details?.items?.[0]?.items?.[0]?.node;
    const seen = a.metrics?.details?.items?.[0];
    return {
      json,
      perf: Math.round((json?.categories.performance.score ?? 0) * 100),
      a11y: Math.round((json?.categories.accessibility.score ?? 0) * 100),
      lcp: show("largest-contentful-paint"),
      line: `FCP ${show("first-contentful-paint")}, LCP ${show("largest-contentful-paint")}, SI ${show("speed-index")}, TBT ${show("total-blocking-time")}, CLS ${show("cumulative-layout-shift")}; LCP element ${node?.nodeLabel?.slice(0, 50) ?? "--"}, painted at ${seen?.observedLargestContentfulPaint ?? "--"} ms (FCP at ${seen?.observedFirstContentfulPaint ?? "--"} ms) without throttling; runner CPU benchmark ${Math.round(json?.environment?.benchmarkIndex ?? 0) || "--"}`,
    };
  };
  for (const path of LIGHTHOUSE) {
    // one run is noisy (total blocking time on a shared runner swings from 150 to 760 ms for the same page):
    // a page under the bar runs four more times and is judged on the median of five, as Lighthouse itself advises
    const runs = [audit(path)];
    console.log(`lighthouse ${path}: performance ${runs[0].perf}, accessibility ${runs[0].a11y} (${runs[0].line})`);
    if (runs[0].perf < 90) {
      for (let i = 0; i < 4; i++) {
        runs.push(audit(path));
        console.log(`  again: performance ${runs.at(-1).perf} (${runs.at(-1).line})`);
      }
    }
    const r = [...runs].sort((x, y) => x.perf - y.perf)[Math.floor(runs.length / 2)];
    scores.push(`| ${path} | ${r.perf}${runs.length > 1 ? ` (median of ${runs.map((x) => x.perf).join(", ")})` : ""} | ${r.a11y} | ${r.lcp} |`);
    if (r.perf < 90) {
      // what held the page back, to know where to look
      const a = r.json?.audits ?? {};
      const el = a["largest-contentful-paint-element"]?.details?.items ?? [];
      const node = el[0]?.items?.[0]?.node?.snippet ?? "?";
      const phases = (el[1]?.items ?? []).map((p) => `${p.phase} ${Math.round(p.timing)} ms`).join(", ");
      const shifts = (a["layout-shifts"]?.details?.items ?? []).slice(0, 3).map((i) => `${i.node?.snippet?.slice(0, 70) ?? "?"} ${i.score?.toFixed?.(3) ?? ""}`);
      const tasks = (a["long-tasks"]?.details?.items ?? []).slice(0, 4).map((t) => `${t.url.replace(base, "")} ${Math.round(t.duration)} ms`);
      console.log(`  LCP element ${node.slice(0, 90)}\n  ${phases}\n  layout shifts: ${shifts.join("; ") || "none"}\n  long tasks: ${tasks.join("; ") || "none"}`);
      fail(path, `Lighthouse performance ${r.perf} (< 90)`);
    }
    if (r.a11y < 95) {
      // the accessibility audits that failed, each with its first element, to know what to fix
      const failed = Object.values(r.json?.audits ?? {}).filter((x) => x.score === 0 && r.json.categories.accessibility.auditRefs.some((ref) => ref.id === x.id && ref.weight > 0));
      for (const x of failed) console.log(`  ${x.id}: ${(x.details?.items?.[0]?.node?.snippet ?? "?").slice(0, 160)}`);
      fail(path, `Lighthouse accessibility ${r.a11y} (< 95)`);
    }
  }
}

server?.kill();
if (process.env.GITHUB_STEP_SUMMARY) {
  const md = [`### check:site\n\n${seen.size} pages at 1440 and 390 px: ${problems.length ? `${problems.length} problems` : "no problems"}`];
  if (scores.length) md.push(`| Page | Performance | Accessibility | LCP |\n| --- | --- | --- | --- |\n${scores.join("\n")}`);
  if (problems.length) md.push(["```", ...problems, "```"].join("\n"));
  appendFileSync(process.env.GITHUB_STEP_SUMMARY, `${md.join("\n\n")}\n`);
}
console.log(`checked ${seen.size} pages at ${WIDTHS.map((w) => w.tag).join(" and ")} px, ${nums.size} shared ${nums.size === 1 ? "figure" : "figures"}, ${anchors.length} anchor links`);
if (problems.length) {
  console.log(`\n${problems.length} problems:\n${problems.join("\n")}`);
  process.exit(1);
}
console.log("no problems");
