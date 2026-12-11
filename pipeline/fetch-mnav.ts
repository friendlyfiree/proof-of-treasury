// Treasury companies holding any coin Coingecko tracks treasuries for (BTC, ETH, SOL, AVAX, BNB, HYPE, ...), with mNAV, cost and holdings, for the mNAV Lab.
// Writes data/coingecko/mnav.json. Keeps the previous file if the list endpoints fail.
import { ATTRIBUTION, cg } from "./lib/coingecko.ts";
import { readJson, writeJson } from "./lib/io.ts";
import { TREASURY_COINS as COINS } from "./lib/coins.ts";
import { existsSync, readdirSync } from "node:fs";

const PRICE_ONLY = ["tether", "usd-coin"]; // stablecoins held by attributed government wallets

const OUT = "data/coingecko/mnav.json";

type ListCompany = { name: string; symbol: string; country: string; total_holdings: number };
type EntityRef = { id: string; symbol: string; name: string; country: string };
type Holding = { coin_id: string; amount: number; average_entry_value_usd?: number; total_entry_value_usd?: number; current_value_usd?: number };
type Profile = {
  name: string;
  symbol: string;
  country: string;
  type?: string;
  website_url?: string | null;
  m_nav?: number | null;
  total_treasury_value_usd?: number | null;
  total_asset_value_per_share_usd?: number | null;
  unrealized_pnl?: number | null;
  holdings?: Holding[];
};

async function entityRefs(): Promise<Map<string, EntityRef>> {
  const out = new Map<string, EntityRef>();
  for (let page = 1; page < 10; page++) {
    const { body } = await cg<EntityRef[]>("/entities/list", { per_page: 250, page });
    for (const r of body) if (!out.has(r.symbol)) out.set(r.symbol, r);
    if (body.length < 250) break;
  }
  return out;
}

async function main(): Promise<void> {
  const refs = await entityRefs();
  const ids = new Map<string, string[]>(); // entity id -> coins it appears under
  const problems: string[] = [];

  for (const coin of COINS) {
    const { body } = await cg<{ companies: ListCompany[] }>(`/companies/public_treasury/${coin}`);
    for (const c of body.companies) {
      const ref = refs.get(c.symbol);
      if (!ref) {
        problems.push(`${coin}: no entity id for ${c.name} (${c.symbol})`);
        continue;
      }
      ids.set(ref.id, [...(ids.get(ref.id) ?? []), coin]);
    }
  }

  const priceRes = await cg<Record<string, { usd: number; usd_24h_change?: number }>>("/simple/price", {
    ids: [...COINS, ...PRICE_ONLY].join(","),
    vs_currencies: "usd",
    include_24hr_change: "true",
  }, 10 * 60_000);

  const companies = [];
  for (const [id, coins] of ids) {
    try {
      const { body: p } = await cg<Profile>(`/public_treasury/${id}`);
      const holdings = (p.holdings ?? [])
        .filter((h) => h.amount > 0)
        .map((h) => ({
          coin: h.coin_id,
          amount: h.amount,
          avg_cost_usd: h.average_entry_value_usd || null,
          cost_usd: h.total_entry_value_usd || null,
          value_usd: h.current_value_usd ?? null,
        }));
      if (!holdings.length) continue;
      companies.push({
        id,
        name: p.name,
        symbol: p.symbol,
        country: p.country,
        website: p.website_url || null,
        listed_under: coins,
        m_nav: typeof p.m_nav === "number" && p.m_nav > 0 ? p.m_nav : null,
        treasury_value_usd: p.total_treasury_value_usd ?? null,
        nav_per_share_usd: p.total_asset_value_per_share_usd ?? null,
        unrealized_pnl_usd: p.unrealized_pnl ?? null,
        holdings,
      });
    } catch (e) {
      problems.push(`${id}: ${(e as Error).message}`);
    }
  }

  if (!companies.length) {
    console.log("No companies fetched, keeping the previous file.");
    return;
  }
  // Governments: every one Coingecko lists, attributed in our registries or not, so the site can show the ones whose
  // addresses we have not traced yet next to the ones we read on-chain.
  const govIds = new Set<string>();
  try {
    const { body: list } = await cg<{ id: string }[]>("/entities/list", { entity_type: "government", per_page: 250 });
    for (const g of list) govIds.add(g.id);
  } catch (err) {
    problems.push(`government list: ${(err as Error).message}`);
  }
  for (const dir of ["data/registry/btc", "data/registry/evm"])
    for (const f of existsSync(dir) ? readdirSync(dir).filter((f) => f.endsWith(".json")) : []) {
      const e = readJson<{ kind: string; coingecko_entity_id: string | null }>(`${dir}/${f}`);
      if (e?.kind === "government" && e.coingecko_entity_id) govIds.add(e.coingecko_entity_id);
    }
  const governments = [];
  for (const id of govIds) {
    try {
      const { body: g } = await cg<{ name: string; holdings: Holding[] }>(`/public_treasury/${id}`);
      governments.push({ id, name: g.name, holdings: g.holdings.map((h) => ({ coin: h.coin_id, amount: h.amount })) });
    } catch (err) {
      problems.push(`government ${id}: ${(err as Error).message}`);
    }
  }

  companies.sort((a, b) => (b.treasury_value_usd ?? 0) - (a.treasury_value_usd ?? 0));
  const prev = readJson<{ companies: unknown[] }>(OUT);
  writeJson(OUT, {
    attribution: ATTRIBUTION,
    sources: ["/companies/public_treasury/{coin_id}", "/public_treasury/{entity_id}", "/entities/list", "/simple/price"],
    fetched_at: priceRes.fetched_at,
    prices: Object.fromEntries([...COINS, ...PRICE_ONLY].map((c) => [c, { usd: priceRes.body[c]?.usd ?? null, change_24h: priceRes.body[c]?.usd_24h_change ?? null }])),
    companies,
    governments,
  });
  console.log(`mNAV: ${companies.length} companies (was ${prev?.companies.length ?? 0}), ${companies.filter((c) => c.m_nav).length} with mNAV.`);
  if (problems.length) console.log(`Problems (${problems.length}):\n- ${problems.slice(0, 15).join("\n- ")}`);
}

await main();
