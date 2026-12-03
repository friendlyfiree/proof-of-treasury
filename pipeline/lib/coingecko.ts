import { createHash } from "node:crypto";
import { coingeckoConfig, type CoinGeckoPlan } from "./env.ts";
import { readJson, writeJson } from "./io.ts";

// One client for both plans. The Analyst (pro) key ends 31 Dec 2026, after that
// the pipeline runs on a free Demo key, so every response is cached on disk.
const PLANS: Record<CoinGeckoPlan, { base: string; header: string; minGapMs: number }> = {
  pro: { base: "https://pro-api.coingecko.com/api/v3", header: "x-cg-pro-api-key", minGapMs: 150 },
  demo: { base: "https://api.coingecko.com/api/v3", header: "x-cg-demo-api-key", minGapMs: 2100 },
};

const CACHE_DIR = ".cache/coingecko";
const DEFAULT_TTL_MS = 6 * 60 * 60 * 1000;

export class CoinGeckoError extends Error {
  readonly status: number;
  readonly path: string;
  constructor(status: number, path: string, detail: string) {
    super(`CoinGecko ${status} on ${path}: ${detail}`);
    this.status = status;
    this.path = path;
  }
}

type Params = Record<string, string | number | undefined>;
type CacheEntry = { fetched_at: string; body: unknown };

const { plan, key } = coingeckoConfig();
const cfg = PLANS[plan];
let lastCall = 0;

export const coingeckoPlan = plan;
export const ATTRIBUTION = "Data by CoinGecko API";

export function endpoint(path: string, params: Params = {}): string {
  const qs = Object.entries(params)
    .filter(([, v]) => v !== undefined)
    .map(([k, v]) => `${k}=${encodeURIComponent(String(v))}`)
    .join("&");
  return qs ? `${path}?${qs}` : path;
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** GET a CoinGecko endpoint. Cached on disk for ttlMs, retried on 429 and 5xx. */
export async function cg<T>(path: string, params: Params = {}, ttlMs = DEFAULT_TTL_MS): Promise<{ body: T; fetched_at: string }> {
  const ep = endpoint(path, params);
  const cacheFile = `${CACHE_DIR}/${createHash("sha1").update(`${plan}:${ep}`).digest("hex")}.json`;
  const cached = readJson<CacheEntry>(cacheFile);
  if (cached && Date.now() - Date.parse(cached.fetched_at) < ttlMs) {
    return { body: cached.body as T, fetched_at: cached.fetched_at };
  }

  for (let attempt = 0; ; attempt++) {
    const wait = lastCall + cfg.minGapMs - Date.now();
    if (wait > 0) await sleep(wait);
    lastCall = Date.now();

    const res = await fetch(cfg.base + ep, { headers: { [cfg.header]: key, accept: "application/json" } });
    if (res.ok) {
      const entry: CacheEntry = { fetched_at: new Date().toISOString(), body: await res.json() };
      writeJson(cacheFile, entry);
      return { body: entry.body as T, fetched_at: entry.fetched_at };
    }
    const retryable = res.status === 429 || res.status >= 500;
    if (!retryable || attempt >= 4) {
      throw new CoinGeckoError(res.status, ep, (await res.text()).slice(0, 200));
    }
    const retryAfter = Number(res.headers.get("retry-after"));
    await sleep(retryAfter > 0 ? retryAfter * 1000 : 2000 * 2 ** attempt);
  }
}
