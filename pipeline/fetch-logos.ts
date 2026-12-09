// Logos for every holder: companies from the website Coingecko lists for them, fund issuers from their own site,
// governments get their flag, validators the icon they publish on-chain (or their published website's). Each image is re-encoded to a 64 px PNG in public/logos, so nothing else from the source is served.
// Writes data/logos.json. Skips logos already on disk unless run with --force.
import { existsSync, mkdirSync, readdirSync } from "node:fs";
import sharp from "sharp";
import { GOV_FLAGS, ISSUERS, LISTED_IN, flagKey, issuerKey } from "../src/lib/brands.ts";
import { cg } from "./lib/coingecko.ts";
import { readJson, writeJson } from "./lib/io.ts";
import { LST_MINTS } from "./lib/lst.ts";

const DIR = "public/logos";
const OUT = "data/logos.json";
const FORCE = process.argv.includes("--force");
const UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36";

type Logo = { file: string; source: "coingecko_website" | "coingecko_rwa" | "coingecko_coin" | "geckoterminal" | "issuer_site" | "flag" | "validator_info"; from: string };
type Out = { note: string; fetched_at: string; logos: Record<string, Logo> };

async function get(url: string, accept = "*/*"): Promise<Response | null> {
  try {
    const r = await fetch(url, { headers: { "user-agent": UA, accept }, redirect: "follow", signal: AbortSignal.timeout(12_000) });
    return r.ok ? r : null;
  } catch {
    return null;
  }
}

async function bytes(url: string): Promise<Buffer | null> {
  const r = await get(url, "image/*");
  if (!r) return null;
  const b = Buffer.from(await r.arrayBuffer());
  if (b.length < 100 || b.length > 2_000_000) return null;
  const head = b.subarray(0, 300).toString("utf8");
  // SVGs: only plain drawings, no scripts, external references or entities
  if (/<svg/i.test(head) || /<\?xml/i.test(head)) return /<script|<image|<!ENTITY|xlink:href="(?!#)|href="(?!#)/i.test(b.toString("utf8")) ? null : b;
  return b;
}

/** Width of an image sharp can read, or 0. */
async function width(b: Buffer) {
  try {
    const m = await sharp(b).metadata();
    return Math.min(m.width ?? 0, m.height ?? 0);
  } catch {
    return 0;
  }
}

/** Icon links in a page, largest first, with apple-touch-icon ahead of plain icons of the same size. */
function icons(html: string, base: string): string[] {
  const out: { href: string; size: number }[] = [];
  for (const tag of html.match(/<link\b[^>]*>/gi) ?? []) {
    const rel = /\brel=["']?([^"'>]+)/i.exec(tag)?.[1]?.toLowerCase() ?? "";
    if (!/icon/.test(rel) || /mask-icon/.test(rel)) continue;
    const href = /\bhref=["']?([^"'\s>]+)/i.exec(tag)?.[1];
    if (!href || href.startsWith("data:")) continue;
    const sizes = /\bsizes=["']?(\d+)x\d+/i.exec(tag)?.[1];
    const size = sizes ? Number(sizes) : /apple-touch/.test(rel) ? 180 : /\.svg/i.test(href) ? 256 : 32;
    try {
      out.push({ href: new URL(href.replace(/&amp;/g, "&"), base).href, size: size + (/apple-touch/.test(rel) ? 1 : 0) });
    } catch {}
  }
  return out.sort((a, b) => b.size - a.size).map((x) => x.href);
}

/** The best square icon a site offers: its declared icons, then /apple-touch-icon.png, then Google's favicon service. */
async function siteIcon(site: string): Promise<Buffer | null> {
  const page = await get(site, "text/html");
  const base = page?.url ?? site;
  const html = page ? await page.text() : "";
  const host = new URL(base).hostname;
  const tries = [...icons(html, base), new URL("/apple-touch-icon.png", base).href, `https://www.google.com/s2/favicons?domain=${host}&sz=128`];
  let best: { b: Buffer; w: number } | null = null;
  for (const u of tries) {
    const b = await bytes(u);
    const w = b ? await width(b) : 0;
    if (b && w > (best?.w ?? 0)) best = { b, w };
    if (best && best.w >= 96) break;
  }
  return best && best.w >= 16 ? best.b : null;
}

/** 64 px PNG. A dark mark on a transparent background would vanish on the site's dark theme, so it goes on white. */
async function save(key: string, img: Buffer) {
  const { data, info } = await sharp(img, { density: 300 }).resize(64, 64, { fit: "contain", background: { r: 0, g: 0, b: 0, alpha: 0 } }).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  let seen = 0, clear = 0, light = 0;
  for (let i = 0; i < data.length; i += 4) {
    if (data[i + 3] < 128) clear++;
    else (seen++, (light += (0.2126 * data[i] + 0.7152 * data[i + 1] + 0.0722 * data[i + 2]) / 255));
  }
  const dark = clear > 0.1 * (seen + clear) && seen > 0 && light / seen < 0.45;
  const out = sharp(data, { raw: info });
  await (dark ? out.flatten({ background: "#ffffff" }) : out).png({ palette: true, compressionLevel: 9 }).toFile(`${DIR}/${key}.png`);
}

async function main() {
  mkdirSync(DIR, { recursive: true });
  const prev = readJson<Out>(OUT)?.logos ?? {};
  const logos: Record<string, Logo> = {};
  const failed: string[] = [];
  const want = (key: string) => FORCE || !prev[key] || !existsSync(`${DIR}/${key}.png`);

  // Fund issuers from their own site, companies from the website on their Coingecko profile
  const mnav = readJson<{ companies: { id: string; website?: string | null }[] }>("data/coingecko/mnav.json");
  // SOL companies outside the mNAV list keep their Coingecko profile in data/coingecko/entities
  const sol = readdirSync("data/coingecko/entities")
    .map((f) => readJson<{ entity_id: string; profile?: { website_url?: string | null } }>(`data/coingecko/entities/${f}`))
    .map((e) => ({ id: e?.entity_id ?? "", website: e?.profile?.website_url ?? null }));
  const companies = new Map([...sol, ...(mnav?.companies ?? [])].filter((c) => c.id && c.website).map((c) => [c.id, c.website!]));
  const sites: { key: string; site: string; source: Logo["source"] }[] = [
    ...ISSUERS.map((b) => ({ key: issuerKey(b.key), site: b.site, source: "issuer_site" as const })),
    ...[...companies].map(([id, site]) => ({ key: id, site, source: "coingecko_website" as const })),
  ];
  const queue = sites.filter((s) => (want(s.key) ? true : ((logos[s.key] = prev[s.key]), false)));
  await Promise.all(
    Array.from({ length: 8 }, async () => {
      for (let s = queue.shift(); s; s = queue.shift()) {
        const img = await siteIcon(s.site).catch(() => null);
        if (img) await save(s.key, img), (logos[s.key] = { file: `/logos/${s.key}.png`, source: s.source, from: s.site });
        else failed.push(s.key);
      }
    }),
  );

  // Governments, the countries validators run in and where the funds are listed: flags from flagcdn.com, two side by side
  // for a joint seizure
  const nodes = Object.values(readJson<{ validators: Record<string, { country?: string | null }> }>("data/onchain/validators.json")?.validators ?? {}).flatMap((v) => (v.country ? [[v.country]] : []));
  const listings = Object.values(LISTED_IN).map((c) => [c]);
  for (const codes of new Map([...Object.values(GOV_FLAGS), ...nodes, ...listings].map((c) => [c.join("-"), c])).values()) {
    const key = flagKey(codes);
    if (!want(key)) {
      logos[key] = prev[key];
      continue;
    }
    const parts = await Promise.all(codes.map((c) => bytes(`https://flagcdn.com/w160/${c}.png`)));
    if (parts.some((p) => !p)) {
      failed.push(key);
      continue;
    }
    const tiles = await Promise.all(parts.map((p) => sharp(p!).resize(64 / codes.length, 48, { fit: "cover" }).png().toBuffer()));
    const flag = await sharp({ create: { width: 64, height: 48, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } } })
      .composite(tiles.map((t, i) => ({ input: t, left: (64 / codes.length) * i, top: 0 })))
      .png()
      .toBuffer();
    await save(key, flag);
    logos[key] = { file: `/logos/${key}.png`, source: "flag", from: "https://flagcdn.com" };
  }

  // Validators: the icon each one publishes in its on-chain validator info, else its published website's icon
  const vals = readJson<{ validators: Record<string, { icon?: string | null; website?: string | null }> }>("data/onchain/validators.json")?.validators ?? {};
  const https = (u?: string | null) => (u && /^https:\/\/[a-z0-9.-]+\.[a-z]{2,}(\/|$)/i.test(u) ? u : null);
  const keep = (key: string) => ((logos[key] = prev[key]), false);
  const vq = Object.entries(vals).filter(([vote, v]) => (https(v.icon) || https(v.website)) && (want(`validator-${vote}`) || keep(`validator-${vote}`)));
  await Promise.all(
    Array.from({ length: 6 }, async () => {
      for (let e = vq.shift(); e; e = vq.shift()) {
        const [vote, v] = e;
        const key = `validator-${vote}`;
        const icon = https(v.icon);
        let img = icon ? await bytes(icon) : null;
        if (img && (await width(img)) < 16) img = null;
        const from = img ? icon! : https(v.website)!;
        if (!img && https(v.website)) img = await siteIcon(https(v.website)!).catch(() => null);
        if (img) await save(key, img).then(() => (logos[key] = { file: `/logos/${key}.png`, source: "validator_info", from }), () => failed.push(key));
        else failed.push(key);
      }
    }),
  );

  // Holders Coingecko lists as a real-world asset: the image of their RWA entry (fetch-rwa), in place of the site icon.
  // Re-fetched when the image address changes.
  const rwa = readJson<{ holders: Record<string, { image: string | null }> }>("data/coingecko/rwa.json")?.holders ?? {};
  for (const [holder, h] of Object.entries(rwa)) {
    const key = `rwa-${holder}`;
    if (!h.image) continue;
    if (!FORCE && prev[key]?.from === h.image && existsSync(`${DIR}/${key}.png`)) {
      logos[key] = prev[key];
      continue;
    }
    const img = await bytes(h.image);
    if (img && (await width(img)) >= 16) await save(key, img).then(() => (logos[key] = { file: `/logos/${key}.png`, source: "coingecko_rwa", from: h.image! }), () => failed.push(key));
    else if (prev[key]) logos[key] = prev[key];
    else failed.push(key);
  }

  // Coins of the mNAV lab: the image /coins/markets gives (fetch-supply), re-fetched when it changes
  const coinImages = readJson<{ coins: Record<string, { image?: string | null }> }>("data/coingecko/supply.json")?.coins ?? {};
  for (const [id, c] of Object.entries(coinImages)) {
    const key = `coin-${id}`;
    const url = https(c.image);
    if (!url) continue;
    if (!FORCE && prev[key]?.from === url && existsSync(`${DIR}/${key}.png`)) {
      logos[key] = prev[key];
      continue;
    }
    const img = await bytes(url);
    if (img && (await width(img)) >= 16) await save(key, img).then(() => (logos[key] = { file: `/logos/${key}.png`, source: "coingecko_coin", from: url }), () => failed.push(key));
    else if (prev[key]) logos[key] = prev[key];
    else failed.push(key);
  }

  // Liquid staking tokens: the image_url of the GeckoTerminal token data the LST pricing already reads (tokens/multi).
  const mints = Object.keys(LST_MINTS).filter((m) => want(`lst-${m}`) || keep(`lst-${m}`));
  if (mints.length) {
    try {
      type Multi = { data: { attributes: { address: string; image_url: string | null } }[] };
      for (let i = 0; i < mints.length; i += 30) {
        const { body } = await cg<Multi>(`/onchain/networks/solana/tokens/multi/${mints.slice(i, i + 30).join(",")}`, {}, 10 * 60_000);
        for (const t of body.data) {
          const key = `lst-${t.attributes.address}`;
          const url = https(t.attributes.image_url);
          const img = url ? await bytes(url) : null;
          if (img && (await width(img)) >= 16) await save(key, img).then(() => (logos[key] = { file: `/logos/${key}.png`, source: "geckoterminal", from: url! }), () => failed.push(key));
          else failed.push(key);
        }
      }
    } catch (err) {
      console.log(`LST logos: ${(err as Error).message.slice(0, 120)}`);
      for (const m of mints) if (prev[`lst-${m}`]) logos[`lst-${m}`] = prev[`lst-${m}`];
    }
  }

  writeJson(OUT, {
    note: "Company logos come from the website listed on each company's Coingecko profile, or from its Coingecko real-world asset entry where it has one (Powered by Coingecko API); coin logos from Coingecko /coins/markets; liquid staking token logos from GeckoTerminal token data; fund logos from the issuer's site; flags from flagcdn.com; validator logos from the icon or website each validator publishes in its on-chain validator info.",
    fetched_at: new Date().toISOString(),
    logos: Object.fromEntries(Object.entries(logos).sort(([a], [b]) => a.localeCompare(b))),
  } satisfies Out);
  console.log(`${Object.keys(logos).length} logos, ${failed.length} without one${failed.length ? `: ${failed.join(", ")}` : ""}`);
}

await main();
