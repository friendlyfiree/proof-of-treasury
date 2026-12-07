// The top 20 holders of each company's own liquid staking token (src/lib/stake-pools.ts), from Coingecko's
// /onchain/networks/solana/tokens/{mint}/top_holders, twice a day, joined with the wallets attributed to that company.
// Coingecko gives no labels on Solana, so the join is ours. Needs a paid plan: on Demo the last file stays.
// Writes data/coingecko/lst-holders.json; a token whose call fails keeps its last entry.
import { readdirSync } from "node:fs";
import { POOL_COMPANY } from "../src/lib/stake-pools.ts";
import { ATTRIBUTION, cg, coingeckoPlan } from "./lib/coingecko.ts";
import { readJson, writeJson } from "./lib/io.ts";
import { LST_MINTS } from "./lib/lst.ts";
import { stepNote } from "./lib/step-notes.ts";

const OUT = "data/coingecko/lst-holders.json";
const PATH = "/onchain/networks/solana/tokens/{mint}/top_holders?holders=20";

type Raw = { data: { attributes: { last_updated_at: string | null; holders: { rank: number; address: string; amount: string; percentage: string | number }[] } } };
export type LstHolder = { rank: number; address: string; amount: number; percentage: number; attributed: boolean };
export type LstTop = { symbol: string; company: string; last_updated_at: string | null; holders: LstHolder[]; read_at: string };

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

const prev = readJson<{ tokens: Record<string, LstTop> }>(OUT)?.tokens ?? {};
const tokens: Record<string, LstTop> = {};
let read = 0;
for (const [mint, company] of Object.entries(POOL_COMPANY)) {
  try {
    const { body } = await cg<Raw>(`/onchain/networks/solana/tokens/${mint}/top_holders`, { holders: "20" }, 30 * 60_000);
    const a = body.data.attributes;
    if (!a.holders?.length) throw new Error("no holders returned");
    const own = attributed.get(company) ?? new Set<string>();
    tokens[mint] = {
      symbol: LST_MINTS[mint] ?? mint.slice(0, 6),
      company,
      last_updated_at: a.last_updated_at,
      holders: a.holders.map((h) => ({ rank: h.rank, address: h.address, amount: Number(h.amount), percentage: Number(h.percentage), attributed: own.has(h.address) })),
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
    note: "Top 20 holders of each company's own liquid staking token. attributed: the address is one of that company's attributed wallets.",
    fetched_at: new Date().toISOString(),
    tokens,
  });
  const notes = Object.values(tokens).map((t) => {
    const mine = t.holders.filter((h) => h.attributed);
    return `${t.symbol}: ${mine.length} of ${t.holders.length} attributed to ${t.company}, best rank ${mine[0]?.rank ?? "none"}`;
  });
  stepNote("lst_holders", notes);
  console.log(`Top holders: ${notes.join("; ")}`);
}
