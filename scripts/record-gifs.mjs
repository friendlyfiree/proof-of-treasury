// Records the README GIFs from a running site: npm run build && npm start, then node scripts/record-gifs.mjs
// BASE picks another site (BASE=https://proof-of-treasury.vercel.app); names pick scenes (node scripts/record-gifs.mjs flow-card).
// Frames are screenshots; sharp joins them into a GIF. Each GIF opens on its last frame, so a still of it shows the result.
import { mkdirSync } from "node:fs";
import { chromium } from "playwright-core";
import sharp from "sharp";

const BASE = process.env.BASE ?? "http://localhost:3000";
// narrow enough for the site's 12 px text to stay readable at the width of a README
const W = 1120;
const H = 720;
const OUT = "docs/gifs";
const only = process.argv.slice(2);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const browser = await chromium.launch({ channel: "chrome" }).catch(() => chromium.launch({ channel: "msedge" }));
const page = await browser.newPage({ viewport: { width: W, height: H }, reducedMotion: "no-preference", colorScheme: "dark" });
mkdirSync(OUT, { recursive: true });

// Screenshots leave the mouse out: the page draws a pointer of its own, as a popover so it also stays over an open dialog
await page.addInitScript(() => {
  addEventListener("load", () =>
    setTimeout(() => {
      const c = document.createElement("div");
      c.popover = "manual";
      c.style.cssText = "position:fixed;inset:auto;margin:0;padding:0;border:0;background:none;overflow:visible;pointer-events:none";
      c.innerHTML = '<svg width="20" height="26" viewBox="0 0 20 26"><path d="M2 2v18l4.6-4.2 3 7 3.2-1.4-3-6.8H16z" fill="#fff" stroke="#07080a" stroke-width="1.5"/></svg>';
      document.body.append(c);
      addEventListener("pointermove", (e) => {
        c.style.left = `${e.clientX}px`;
        c.style.top = `${e.clientY}px`;
        if (c.matches(":popover-open")) c.hidePopover();
        c.showPopover();
      }, true);
    }, 300),
  );
});
let at = { x: W * 0.6, y: H * 0.75 };
/** Takes the pointer to an element, at a speed the eye can follow, and clicks it. */
async function click(locator, { press = true } = {}) {
  await locator.scrollIntoViewIfNeeded();
  const b = await locator.boundingBox();
  const to = { x: b.x + Math.min(b.width / 2, 260), y: b.y + b.height / 2 };
  for (let i = 1; i <= 10; i++) {
    await page.mouse.move(at.x + ((to.x - at.x) * i) / 10, at.y + ((to.y - at.y) * i) / 10);
    await sleep(40);
  }
  at = to;
  await sleep(200);
  if (press) await page.mouse.click(to.x, to.y);
}

/**
 * Screenshots the page while run() plays, then writes a looping GIF with each frame shown as long as it was on screen.
 * poster (ms) opens the GIF on its last frame for that long, so a viewer who sees only the first frame sees the result.
 */
async function record(name, run, { fps = 8, width = 1000, hold = 2500, poster = 1500 } = {}) {
  if (only.length && !only.includes(name)) return;
  const frames = [];
  let on = true;
  const loop = (async () => {
    while (on) {
      const t = Date.now();
      // a page in the middle of navigating cannot be captured, or comes out empty: that frame is skipped
      const buf = await page.screenshot({ type: "png" }).catch(() => null);
      if (buf && buf.length > 20_000) frames.push({ buf, t });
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

const wants = (name) => !only.length || only.includes(name);
/** Opens a page and lets its entrance finish before the recording starts. */
async function open(path = "/", height = H) {
  await page.setViewportSize({ width: W, height });
  await page.goto(BASE + path, { waitUntil: "load" });
  await sleep(1800);
}
/** Types into the command line as a visitor would, and runs it. */
async function command(text) {
  await click(page.getByRole("combobox", { name: /ticker or command/i }));
  await page.keyboard.type(text, { delay: 110 });
  await sleep(500);
  await page.keyboard.press("Enter");
}
/** Scrolls by px in a few steps: every step is a full frame, so there are not many. */
async function scroll(px, steps = 5) {
  for (let i = 0; i < steps; i++) {
    await page.mouse.wheel(0, px / steps);
    await sleep(120);
  }
}

// 1. The home page: the total counts up and is re-priced at live Coingecko prices, the ETF map fills, Replay plays the
// latest real moves oldest first, then the findings, the proof list and what the ETFs paid
if (wants("live-home")) {
  await page.setViewportSize({ width: W, height: H });
  await page.goto("about:blank");
}
await record("live-home", async () => {
  await page.goto(BASE, { waitUntil: "commit" });
  await sleep(3200);
  await scroll(300);
  await click(page.getByRole("button", { name: /replay/i }));
  await sleep(5200);
  await page.locator("section[aria-label='How it works']").scrollIntoViewIfNeeded();
  await page.evaluate(() => {
    const y = document.querySelector("section[aria-label='How it works']").getBoundingClientRect().top;
    window.scrollBy(0, y - 130);
  });
  await sleep(2600);
  await page.evaluate(() => window.scrollTo(0, 0));
  await sleep(1400);
}, { fps: 6, hold: 2000 });

// 2. The flow card: the button over the ETF map opens it on 7 days; 24 hours, 30 days, then 7 days again with Fidelity's
// row open on its largest transactions
if (wants("flow-card")) await open("/", 900);
await record("flow-card", async () => {
  await sleep(700);
  await click(page.getByRole("button", { name: /flow card: sol in and out/i }));
  await sleep(3200);
  const card = page.locator("dialog.fc-dialog");
  await click(card.getByRole("button", { name: "24H", exact: true }));
  await sleep(2400);
  await click(card.getByRole("button", { name: "30D", exact: true }));
  await sleep(2600);
  await click(card.getByRole("button", { name: "7D", exact: true }));
  await sleep(1800);
  await click(card.getByRole("button", { name: /moves? of FSOL/i }));
  await sleep(1800);
}, { hold: 3000 });

// 3. VERIFY ETFS: the ETF page opens and the browser re-reads every account of the SOL ETFs, one cell per account
if (wants("etf-monitor")) await open();
await record("etf-monitor", async () => {
  await sleep(400);
  await command("verify etfs");
  await page.waitForURL(/\/etfs/, { timeout: 20_000 });
  await page.waitForSelector("#mon .vc-stamp", { timeout: 60_000 });
  await sleep(2200);
});

// 4. WHY MSOL: the fund page opens at its case: the first deposit is the seed in the prospectus, with the transaction and the
// filing. At the top of the page X labels every figure with the Coingecko endpoint or Solana RPC method behind it, Esc
// clears the labels, and the link to the case closes the round
if (wants("why-these-addresses")) await open();
await record("why-these-addresses", async () => {
  await sleep(400);
  await command("why msol");
  await page.waitForSelector("#why.ring-once, #why:target");
  await sleep(2600);
  await page.evaluate(() => window.scrollTo(0, 0));
  await sleep(900);
  await page.keyboard.press("x");
  await sleep(3000);
  await page.keyboard.press("Escape");
  await sleep(500);
  await click(page.getByRole("link", { name: /why these addresses/i }).first());
  await sleep(1000);
  await click(page.locator("#why a", { hasText: "tx" }).first(), { press: false });
  await sleep(1400);
});

await browser.close();
