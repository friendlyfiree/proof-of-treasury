// Holders Coingecko lists as a real-world asset (data/registry/rwa-map.json): their logo, the tokens that carry their
// shares on chains, and the aggregated on-chain price of those tokens, from /rwas/{id}?tokens=true&tokenized_market_data=true.
// The exchange price stays the main one: this is the price that still moves when the US market is closed.
// Writes data/coingecko/rwa.json; a holder whose call fails keeps its last entry.
import { ATTRIBUTION, cg } from "./lib/coingecko.ts";
import { readJson, writeJson } from "./lib/io.ts";
import { stepNote } from "./lib/step-notes.ts";

const OUT = "data/coingecko/rwa.json";
const PATH = "/rwas/{id}?tokens=true&tokenized_market_data=true";

type Raw = {
  id: string;
  name: string;
  symbol: string;
  image?: { small?: string | null } | null;
  tokens?: { id: string; symbol: string; name: string; platforms: Record<string, string>; issuer_details?: { name?: string | null } | null }[];
  tokenized_market_data?: { current_price: number | null; total_volume: number | null; price_change_percentage_24h: number | null; last_updated: string | null } | null;
};
export type RwaEntry = {
  rwa: string;
  name: string;
  symbol: string;
  image: string | null;
  price: number | null;
  volume_24h: number | null;
  change_24h: number | null;
  price_updated: string | null;
  solana: { name: string; symbol: string; address: string; issuer: string | null }[];
  chains: number;
  read_at: string;
};

const map = readJson<{ holders: { holder: string; rwa: string }[] }>("data/registry/rwa-map.json")?.holders ?? [];
const prev = readJson<{ holders: Record<string, RwaEntry> }>(OUT)?.holders ?? {};
const holders: Record<string, RwaEntry> = {};
const failed: string[] = [];

for (const { holder, rwa } of map) {
  try {
    const { body } = await cg<Raw>(`/rwas/${rwa}`, { tokens: "true", tokenized_market_data: "true" }, 30 * 60_000);
    if (body.id !== rwa) throw new Error(`asked for ${rwa}, got ${body.id}`);
    const m = body.tokenized_market_data;
    const tokens = body.tokens ?? [];
    holders[holder] = {
      rwa,
      name: body.name,
      symbol: body.symbol.toUpperCase(),
      image: body.image?.small ?? null,
      price: m?.current_price ?? null,
      volume_24h: m?.total_volume ?? null,
      change_24h: m?.price_change_percentage_24h ?? null,
      price_updated: m?.last_updated ?? null,
      solana: tokens.filter((t) => t.platforms?.solana).map((t) => ({ name: t.name, symbol: t.symbol.toUpperCase(), address: t.platforms.solana, issuer: t.issuer_details?.name ?? null })),
      chains: new Set(tokens.flatMap((t) => Object.keys(t.platforms ?? {}).filter((k) => t.platforms[k]))).size,
      read_at: new Date().toISOString(),
    };
  } catch (err) {
    failed.push(holder);
    if (prev[holder]) holders[holder] = prev[holder];
    console.log(`${rwa}: ${(err as Error).message.slice(0, 120)}`);
  }
}

const read = map.length - failed.length;
if (!read) {
  stepNote("rwa", `failed: no holder read (${failed.length} errors), the last file stays`);
  console.log("No RWA entry read, keeping the previous file.");
  process.exitCode = 1;
} else {
  writeJson(OUT, {
    attribution: ATTRIBUTION,
    source: PATH,
    note: "Holders listed as real-world assets: logo, tokens on Solana and the aggregated on-chain price of their tokenized shares (not the exchange price).",
    fetched_at: new Date().toISOString(),
    holders,
  });
  const priced = Object.values(holders).filter((h) => h.price !== null).length;
  stepNote("rwa", { holders: map.length, read, failed, priced, on_solana: Object.values(holders).filter((h) => h.solana.length).length });
  console.log(`Coingecko RWA: ${read} of ${map.length} holders read, ${priced} with an on-chain price.`);
}
