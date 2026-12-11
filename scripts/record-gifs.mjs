// Records the README GIFs from a running site: npm run build && npm start, then node scripts/record-gifs.mjs
// BASE picks another site (BASE=https://proof-of-treasury.vercel.app); names pick scenes (node scripts/record-gifs.mjs verify-live).
// Frames are screenshots; sharp joins them into a GIF.
import { mkdirSync } from "node:fs";
import { chromium } from "playwright-core";
import sharp from "sharp";

const BASE = process.env.BASE ?? "http://localhost:3000";
const W = 1280;
const H = 800;
const OUT = "docs/gifs";
const only = process.argv.slice(2);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const browser = await chromium.launch({ channel: "chrome" }).catch(() => chromium.launch({ channel: "msedge" }));
const page = await browser.newPage({ viewport: { width: W, height: H }, reducedMotion: "no-preference", colorScheme: "dark" });
mkdirSync(OUT, { recursive: true });

/**
 * Screenshots the page while run() plays, then writes a looping GIF with each frame shown as long as it was on screen.
 * poster (ms) opens the GIF on its last frame for that long, so a viewer who sees only the first frame sees the result.
 */
async function record(name, run, { fps = 8, width = 960, hold = 2500, poster = 0 } = {}) {
  if (only.length && !only.includes(name)) return;
  const frames = [];
  let on = true;
  const loop = (async () => {
    while (on) {
      const t = Date.now();
      // a page in the middle of navigating cannot be captured: that frame is skipped
      const buf = await page.screenshot({ type: "png" }).catch(() => null);
      if (buf) frames.push({ buf, t });
      const wait = 1000 / fps - (Date.now() - t);
      if (wait > 0) await sleep(wait);
    }
  })();
  await run();
  on = false;
  await loop;
  const delay = frames.map((f, i) => (i < frames.length - 1 ? Math.max(40, frames[i + 1].t - f.t) : hold));
  const small = await Promise.all(frames.map((f) => sharp(f.buf).resize(width).png().toBuffer()));
  if (poster) {
    small.unshift(small.at(-1));
    delay.unshift(poster);
  }
  await sharp(small, { join: { animated: true } }).gif({ delay, loop: 0, colours: 96, effort: 8, dither: 0 }).toFile(`${OUT}/${name}.gif`);
  console.log(`${name}.gif: ${small.length} frames, ${(delay.reduce((a, b) => a + b, 0) / 1000).toFixed(1)} s`);
}

// 1. Type VERIFY BSOL in the command line: the proof opens, the browser re-reads 139 stake accounts, the slip prints and is stamped
if (!only.length || only.includes("verify-live")) {
  await page.goto(BASE, { waitUntil: "load" });
  await sleep(1500);
}
await record("verify-live", async () => {
  await sleep(400);
  await page.getByRole("combobox", { name: /ticker or command/i }).click();
  await page.keyboard.type("verify bsol", { delay: 110 });
  await sleep(500);
  await page.keyboard.press("Enter");
  await page.waitForSelector(".vl-stamp", { timeout: 60_000 });
  await page.locator(".vl-slot").scrollIntoViewIfNeeded();
  await page.evaluate(() => window.scrollBy(0, 160));
  await sleep(3000);
}, { poster: 1500 });

// 2. The home page: the total counts up and re-prices at live Coingecko prices, the proof map fills,
// then Replay plays the latest real moves again, oldest first, flashing each holder on the map
await page.goto("about:blank");
await record(
  "live-home",
  async () => {
    await page.goto(BASE, { waitUntil: "commit" });
    await sleep(3000);
    await page.getByRole("button", { name: /replay/i }).click();
    // ten moves, 850 ms apart
    await sleep(8300);
  },
  { fps: 6, hold: 1400, poster: 1200 },
);

// 3. Type CUSH, pick the SOL companies, then two of them: next to each Cushion, how much of the reported SOL is at its addresses
if (!only.length || only.includes("cushion")) {
  await page.goto(BASE, { waitUntil: "load" });
  await sleep(1500);
}
await record("cushion", async () => {
  await sleep(400);
  await page.getByRole("combobox", { name: /ticker or command/i }).click();
  await page.keyboard.type("cush", { delay: 110 });
  await sleep(500);
  await page.keyboard.press("Enter");
  await page.waitForSelector("#cush", { timeout: 20_000 });
  await sleep(1600);
  const lab = page.locator("#lab-trsy");
  await lab.getByRole("button", { name: /^SOL/ }).click();
  await sleep(1200);
  for (const name of ["Solana Company", "Forward Industries"]) {
    await lab.locator("tbody tr", { hasText: name }).first().click();
    await sleep(3200);
  }
}, { poster: 1500 });

// 3b. Type VERIFY ETFS: the ETF page opens and the browser re-reads every account of the SOL ETFs, one cell per account
if (!only.length || only.includes("etf-monitor")) {
  await page.goto(BASE, { waitUntil: "load" });
  await sleep(1500);
}
await record("etf-monitor", async () => {
  await sleep(400);
  await page.getByRole("combobox", { name: /ticker or command/i }).click();
  await page.keyboard.type("verify etfs", { delay: 110 });
  await sleep(500);
  await page.keyboard.press("Enter");
  await page.waitForURL(/\/etfs/, { timeout: 20_000 });
  await page.waitForSelector("#mon .vc-stamp", { timeout: 60_000 });
  await sleep(3000);
}, { poster: 1500 });

// 3c. The flow card: the button over the SOL ETF map opens it, it rises in and counts up; then 30 days, a fund's
// largest moves with their transactions, and 24 hours
if (!only.length || only.includes("flow-card")) {
  await page.goto(BASE, { waitUntil: "load" });
  await sleep(2000);
}
await record("flow-card", async () => {
  await sleep(600);
  await page.getByRole("button", { name: /flow card: sol in and out/i }).click();
  await sleep(3600);
  const card = page.locator("dialog.fc-dialog");
  await card.getByRole("button", { name: "30D", exact: true }).click();
  await sleep(2600);
  await card.locator("button[aria-expanded]").first().click();
  await sleep(2600);
  await card.getByRole("button", { name: "24H", exact: true }).click();
  await sleep(2400);
}, { poster: 1500 });

// 4. Type WHY MSOL: the fund page opens at its case and rings it once: the first deposit is the prospectus seed, with the transaction and the filing
if (!only.length || only.includes("why-these-addresses")) {
  await page.goto(BASE, { waitUntil: "load" });
  await sleep(1500);
}
await record("why-these-addresses", async () => {
  await sleep(400);
  await page.getByRole("combobox", { name: /ticker or command/i }).click();
  await page.keyboard.type("why msol", { delay: 110 });
  await sleep(500);
  await page.keyboard.press("Enter");
  await page.waitForSelector("#why.ring-once, #why:target");
  await sleep(3400);
  await page.locator("#why a", { hasText: "tx" }).first().hover();
  await sleep(1800);
});

// 5. The block tape: the funds' validators' leader windows pass the current slot. A window behind it shows its four blocks
// made, the next one ahead when it leads and the funds staked there, each in its tooltip (focus keeps it with the moving window)
if (!only.length || only.includes("live-blocks")) {
  await page.goto(`${BASE}/staking`, { waitUntil: "load" });
  await page.waitForSelector("#blk a.bg-accent", { timeout: 90_000 });
  // the panel just under the bar that stays on top
  await page.locator("#blk").evaluate((e) => {
    const top = [...document.querySelectorAll("body *")].filter((x) => ["sticky", "fixed"].includes(getComputedStyle(x).position) && x.getBoundingClientRect().top <= 1);
    const bar = Math.max(0, ...top.map((x) => x.getBoundingClientRect().bottom));
    window.scrollTo(0, e.getBoundingClientRect().top + window.scrollY - bar - 8);
  });
  await sleep(1500);
}
await record("live-blocks", async () => {
  await sleep(4000);
  await page.locator("#blk a.bg-accent").last().focus();
  await sleep(5000);
  await page.locator('#blk a[href*="/account/"]').first().focus();
  await sleep(5000);
  await page.evaluate(() => document.activeElement instanceof HTMLElement && document.activeElement.blur());
  await sleep(4000);
});

// 6. Sources mode on Forward Industries: every figure carries the Coingecko endpoint or Solana RPC method behind it, the
// labels follow the page down to the holdings and the transfer list, close with Esc and come back with X
if (!only.length || only.includes("sources-mode")) {
  await page.goto(`${BASE}/entity/forward-industries`, { waitUntil: "load" });
  await sleep(2500);
  await page.keyboard.press("x");
  await sleep(800);
}
await record(
  "sources-mode",
  async () => {
    await sleep(2200);
    for (let i = 0; i < 6; i++) {
      await page.mouse.wheel(0, 110);
      await sleep(160);
    }
    await sleep(2800);
    await page.keyboard.press("Escape");
    await sleep(1000);
    await page.evaluate(() => window.scrollTo(0, 0));
    await sleep(900);
    await page.keyboard.press("x");
    await sleep(600);
  },
  { hold: 1500 },
);

await browser.close();
