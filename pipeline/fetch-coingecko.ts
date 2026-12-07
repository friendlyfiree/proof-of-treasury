// Fetches SOL treasury companies, their purchase history and holding charts,
// and daily SOL prices from Coingecko into data/coingecko/.
// If an endpoint fails (for example a Pro-only endpoint on a Demo key), the
// previously stored file is kept, so the site never loses data.
import { ATTRIBUTION, CoinGeckoError, cg, coingeckoPlan, endpoint } from "./lib/coingecko.ts";
import { isoDay, readJson, writeJson } from "./lib/io.ts";
import { valueTx } from "./lib/price-check.ts";

const OUT = "data/coingecko";
const COIN = "solana";

type Company = {
  name: string;
  symbol: string;
  country: string;
  total_holdings: number;
  total_entry_value_usd: number;
  total_current_value_usd: number;
  percentage_of_total_supply: number;
};
type TreasuryList = { total_holdings: number; total_value_usd: number; market_cap_dominance: number; companies: Company[] };
type EntityRef = { id: string; symbol: string; name: string; country: string };
type Tx = {
  date: number;
  source_url: string;
  coin_id: string;
  type: string;
  holding_net_change: number;
  transaction_value_usd: number;
  holding_balance: number;
  average_entry_value_usd: number;
};
type HoldingChart = { holdings: [number, number][]; holding_value_in_usd: [number, number][] };
type PricePoint = [day: string, usd: number];

const problems: string[] = [];

function note(err: unknown, what: string): void {
  const msg = err instanceof CoinGeckoError ? `${err.status} ${err.path}` : String(err);
  problems.push(`${what}: ${msg}`);
}

async function solPrices(): Promise<Map<string, number>> {
  const file = `${OUT}/sol-price-daily.json`;
  const stored = readJson<{ prices: PricePoint[] }>(file);
  const byDay = new Map<string, number>(stored?.prices ?? []);
  // Demo keys only get the last 365 days, so merge into what is already stored.
  const params = { vs_currency: "usd", days: coingeckoPlan === "pro" ? "max" : 365, interval: "daily" };
  try {
    const { body, fetched_at } = await cg<{ prices: [number, number][] }>(`/coins/${COIN}/market_chart`, params);
    for (const [ms, usd] of body.prices) byDay.set(isoDay(ms), usd);
    const prices = [...byDay.entries()].sort(([a], [b]) => a.localeCompare(b));
    writeJson(file, {
      attribution: ATTRIBUTION,
      source: endpoint(`/coins/${COIN}/market_chart`, params),
      note: "USD price of SOL at 00:00 UTC of each day",
      fetched_at,
      prices,
    });
  } catch (err) {
    note(err, "SOL daily prices");
  }
  return byDay;
}

async function allTransactions(entityId: string): Promise<{ txs: Tx[]; complete: boolean }> {
  const txs: Tx[] = [];
  const perPage = 100;
  for (let page = 1; ; page++) {
    try {
      const { body } = await cg<{ transactions: Tx[] }>(`/public_treasury/${entityId}/transaction_history`, {
        coin_ids: COIN,
        per_page: perPage,
        page,
      });
      txs.push(...body.transactions);
      if (body.transactions.length < perPage) return { txs, complete: true };
    } catch (err) {
      if (page === 1) throw err;
      note(err, `${entityId} transactions page ${page}`);
      return { txs, complete: false };
    }
  }
}

async function entity(ref: EntityRef, prices: Map<string, number>): Promise<boolean> {
  const file = `${OUT}/entities/${ref.id}.json`;
  try {
    const profile = await cg<Record<string, unknown>>(`/public_treasury/${ref.id}`);
    const { txs, complete } = await allTransactions(ref.id);
    const chart = await cg<HoldingChart>(`/public_treasury/${ref.id}/${COIN}/holding_chart`, { days: "max" });

    const transactions = txs
      .sort((a, b) => a.date - b.date)
      .map((tx) => {
        const day = isoDay(tx.date);
        // Coingecko often reports 0 USD, or a value far from the market: use that day's SOL price then.
        const v = valueTx(Math.abs(tx.holding_net_change), tx.transaction_value_usd, prices.get(day) ?? null);
        const source = v.source === "cg" ? "coingecko_transaction_history" : v.source === "fixed" ? "computed_sol_daily_price_cg_off" : v.source ? "computed_sol_daily_price" : null;
        return { ...tx, day, value_usd: v.value, value_usd_source: source, ...(v.cg_value !== null ? { coingecko_value_usd: v.cg_value } : {}) };
      });

    writeJson(file, {
      attribution: ATTRIBUTION,
      entity_id: ref.id,
      name: ref.name,
      symbol: ref.symbol,
      country: ref.country,
      sources: {
        profile: `/public_treasury/${ref.id}`,
        transactions: endpoint(`/public_treasury/${ref.id}/transaction_history`, { coin_ids: COIN }),
        holding_chart: endpoint(`/public_treasury/${ref.id}/${COIN}/holding_chart`, { days: "max" }),
      },
      fetched_at: profile.fetched_at,
      profile: profile.body,
      transactions_complete: complete,
      transactions,
      holding_chart: chart.body,
    });
    return true;
  } catch (err) {
    note(err, `entity ${ref.id} (kept stored file if any)`);
    return false;
  }
}

async function main(): Promise<void> {
  console.log(`Coingecko plan: ${coingeckoPlan}`);
  const prices = await solPrices();

  const list = await cg<TreasuryList>(`/companies/public_treasury/${COIN}`);
  const refs = (await cg<EntityRef[]>("/entities/list", { per_page: 250 })).body;
  const bySymbol = new Map(refs.map((r) => [r.symbol, r]));

  const companies = list.body.companies.map((c) => ({ ...c, entity_id: bySymbol.get(c.symbol)?.id ?? null }));
  for (const c of companies) if (!c.entity_id) problems.push(`no entity id for ${c.name} (${c.symbol})`);

  writeJson(`${OUT}/treasury-solana.json`, {
    attribution: ATTRIBUTION,
    source: `/companies/public_treasury/${COIN}`,
    fetched_at: list.fetched_at,
    total_holdings: list.body.total_holdings,
    total_value_usd: list.body.total_value_usd,
    market_cap_dominance: list.body.market_cap_dominance,
    companies,
  });

  let ok = 0;
  for (const c of companies) {
    const ref = c.entity_id ? bySymbol.get(c.symbol) : undefined;
    if (ref && (await entity(ref, prices))) ok++;
  }

  console.log(`SOL prices: ${prices.size} days. Companies: ${companies.length}, entity files written: ${ok}.`);
  if (problems.length) console.log(`Problems (${problems.length}):\n- ${problems.join("\n- ")}`);
}

await main();
