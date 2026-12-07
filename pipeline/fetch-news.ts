// Headlines from Coingecko's /news for the coins in data/registry/news-aliases.json (solana always), twice a day:
// pages of 20 until an item is older than the newest one stored, at most 15 pages a coin. Keeps 30 days in
// data/coingecko/news.json, one row per URL, and only title, url, source_name, posted_at and related_coin_ids.
// Needs a paid plan: on Demo the stored list stays, and the pages show its date.
import { ATTRIBUTION, cg, coingeckoPlan } from "./lib/coingecko.ts";
import { readJson, writeJson } from "./lib/io.ts";
import { stepNote } from "./lib/step-notes.ts";
import type { Aliases, NewsItem } from "../src/lib/news.ts";

const OUT = "data/coingecko/news.json";
const PAGES = 15;
const KEEP_DAYS = 30;
const PATH = "/news?coin_id={coin}&type=news&language=en&per_page=20&page={n}";

type Raw = { title: string; url: string; source_name: string; posted_at: string; related_coin_ids?: string[] | null };
type File = { fetched_at: string; items: NewsItem[] };

// the site writes no long dashes: a spaced one becomes a comma, any other a hyphen
const plain = (t: string) => t.replace(/\s+[\u2013\u2014]\s+/g, ", ").replace(/[\u2013\u2014]/g, "-");

if (coingeckoPlan === "demo") {
  stepNote("news", "skipped: needs a paid plan");
  console.log("Coingecko news needs a paid plan: skipped, the stored list stays.");
  process.exit(0);
}

const aliases = readJson<Aliases>("data/registry/news-aliases.json");
const coins = [...new Set(["solana", ...(aliases?.coins ?? [])])];
const prev = readJson<File>(OUT);
const byUrl = new Map((prev?.items ?? []).map((i) => [i.url, { ...i, title: plain(i.title), source_name: plain(i.source_name) }]));
const newest = (prev?.items ?? []).reduce((a, i) => Math.max(a, Date.parse(i.posted_at)), 0);

const read: Record<string, number> = {};
const failed: string[] = [];
for (const coin of coins) {
  let n = 0;
  try {
    for (let page = 1; page <= PAGES; page++) {
      const { body } = await cg<Raw[]>("/news", { coin_id: coin, type: "news", language: "en", per_page: "20", page: String(page) }, 10 * 60_000);
      if (!Array.isArray(body) || !body.length) break;
      for (const r of body) {
        if (!r.url || !r.title || !r.posted_at) continue;
        n++;
        const old = byUrl.get(r.url);
        const coinsOf = [...new Set([...(old?.related_coin_ids ?? []), ...(r.related_coin_ids ?? [])])];
        byUrl.set(r.url, { title: plain(r.title), url: r.url, source_name: plain(r.source_name), posted_at: r.posted_at, related_coin_ids: coinsOf });
      }
      // stop once a page reaches what the last run already stored
      if (body.some((r) => Date.parse(r.posted_at) <= newest)) break;
    }
    read[coin] = n;
  } catch (err) {
    failed.push(coin);
    console.log(`${coin}: ${(err as Error).message.slice(0, 120)}`);
  }
}

if (!Object.keys(read).length) {
  stepNote("news", `failed: no feed read (${failed.join(", ")}), the stored list stays`);
  console.log("No news read, keeping the stored list.");
  process.exitCode = 1;
} else {
  const cutoff = Date.now() - KEEP_DAYS * 86_400_000;
  const items = [...byUrl.values()].filter((i) => Date.parse(i.posted_at) >= cutoff).sort((a, b) => Date.parse(b.posted_at) - Date.parse(a.posted_at));
  writeJson(OUT, {
    attribution: ATTRIBUTION,
    source: PATH,
    note: "Headlines only: title, link, source and time. Matched to holders by data/registry/news-aliases.json.",
    fetched_at: new Date().toISOString(),
    items,
  });
  stepNote("news", { read, failed, kept: items.length });
  console.log(`Coingecko news: ${Object.entries(read).map(([c, n]) => `${c} ${n}`).join(", ")} items read, ${items.length} kept.`);
}
