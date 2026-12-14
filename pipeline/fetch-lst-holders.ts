// The top 20 holders of each company's own liquid staking token (src/lib/stake-pools.ts), from Coingecko's
// /onchain/networks/solana/tokens/{mint}/top_holders, twice a day, joined with the wallets attributed to that company.
// Coingecko gives no labels on Solana, so the join is ours. Each share is the holder's amount over the mint's supply on
// Solana; Coingecko's own percentage is kept next to it. Needs a paid plan: on Demo the last file stays.
// Writes data/coingecko/lst-holders.json; a token whose call fails keeps its last entry.
import { readdirSync } from "node:fs";
import { POOL_COMPANY } from "../src/lib/stake-pools.ts";
import { ATTRIBUTION, cg, coingeckoPlan } from "./lib/coingecko.ts";
import { readJson, writeJson } from "./lib/io.ts";
import { LST_MINTS } from "./lib/lst.ts";
import { rpc } from "./lib/solana.ts";
import { stepNote } from "./lib/step-notes.ts";

const OUT = "data/coingecko/lst-holders.json";
const PATH = "/onchain/networks/solana/tokens/{mint}/top_holders?holders=20";

type Raw = { data: { attributes: { last_updated_at: string | null; holders: { rank: number; address: string; amount: string; percentage: string | number }[] } } };
export type LstHolder = { rank: number; address: string; amount: number; percentage: number; coingecko_percentage: number; attributed: boolean };
export type LstTop = { symbol: string; company: string; last_updated_at: string | null; supply: number | null; coingecko_supply: number | null; holders: LstHolder[]; read_at: string };

if (coingeckoPlan === "demo") {
  stepNote("lst_holders", "skipped: needs a paid plan");
  console.log("Top token holders need a paid plan: skipped, the last file stays.");
  process.exit(0);
}

// every address attributed to each company
const attributed = new Map<string, Set<string>>();
for (const f of readdirSync("data/onchain/entities").filter((x) => x.endsWith(".json"))) {
  const e = readJson<{ entity_id: string; wallets: { address: string }[] }>(`data/onchain/entities/${f}`);
  if (e) attributed.set(e.entity_id, new Set(e.wallets.map((w) => w.address)));
}

/** The mint's supply on Solana, in tokens, or null when no RPC gives it. */
async function mintSupply(mint: string): Promise<number | null> {
  try {
    const { value } = await rpc<{ value: { amount: string; decimals: number } }>("getTokenSupply", [mint, { commitment: "finalized" }]);
    const n = Number(value.amount) / 10 ** value.decimals;
    return n > 0 ? n : null;
  } catch {
    return null;
  }
}
/** The supply behind Coingecko's percentages: the largest holder's amount over its share. */
function coingeckoSupply(holders: { amount: number; percentage: number }[]): number | null {
  const top = holders.reduce((a, h) => (h.amount > a.amount ? h : a));
  return top.percentage > 0 ? (top.amount / top.percentage) * 100 : null;
}

const prev = readJson<{ tokens: Record<string, LstTop> }>(OUT)?.tokens ?? {};
const tokens: Record<string, LstTop> = {};
let read = 0;
for (const [mint, company] of Object.entries(POOL_COMPANY)) {
  try {
    const { body } = await cg<Raw>(`/onchain/networks/solana/tokens/${mint}/top_holders`, { holders: "20" }, 30 * 60_000);
    const a = body.data.attributes;
    if (!a.holders?.length) throw new Error("no holders returned");
    const own = attributed.get(company) ?? new Set<string>();
    const raw = a.holders.map((h) => ({ rank: h.rank, address: h.address, amount: Number(h.amount), percentage: Number(h.percentage) }));
    const supply = await mintSupply(mint);
    tokens[mint] = {
      symbol: LST_MINTS[mint] ?? mint.slice(0, 6),
      company,
      last_updated_at: a.last_updated_at,
      supply,
      coingecko_supply: coingeckoSupply(raw),
      holders: raw.map((h) => ({ ...h, percentage: supply ? (h.amount / supply) * 100 : h.percentage, coingecko_percentage: h.percentage, attributed: own.has(h.address) })),
      read_at: new Date().toISOString(),
    };
    read++;
  } catch (err) {
    if (prev[mint]) tokens[mint] = prev[mint];
    console.log(`${LST_MINTS[mint] ?? mint}: ${(err as Error).message.slice(0, 120)}`);
  }
}

if (!read) {
  stepNote("lst_holders", "failed: no token read, the last file stays");
  console.log("No top holders read, keeping the previous file.");
  process.exitCode = 1;
} else {
  writeJson(OUT, {
    attribution: ATTRIBUTION,
    source: PATH,
    note: "Top 20 holders of each company's own liquid staking token. percentage: the holder's amount over supply, the mint's supply on Solana (getTokenSupply), or Coingecko's own percentage when supply is null. coingecko_percentage: the percentage Coingecko gives. coingecko_supply: the supply behind it, the largest holder's amount over its coingecko_percentage. attributed: the address is one of that company's attributed wallets.",
    fetched_at: new Date().toISOString(),
    tokens,
  });
  const notes = Object.values(tokens).map((t) => {
    const mine = t.holders.filter((h) => h.attributed);
    return `${t.symbol}: ${mine.length} of ${t.holders.length} attributed to ${t.company}, best rank ${mine[0]?.rank ?? "none"}`;
  });
  stepNote("lst_holders", notes);
  const off = Object.values(tokens)
    .filter((t) => t.supply && t.coingecko_supply && Math.abs(t.coingecko_supply / t.supply - 1) > 0.01)
    .map((t) => ({ symbol: t.symbol, supply: Math.round(t.supply!), coingecko_supply: Math.round(t.coingecko_supply!) }));
  if (off.length) stepNote("lst_supply_differs", off);
  console.log(`Top holders: ${notes.join("; ")}`);
}
