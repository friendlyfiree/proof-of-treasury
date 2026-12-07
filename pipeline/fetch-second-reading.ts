// The second reading: every attributed Solana wallet read again through Coingecko's on-chain wallet balances API,
// next to our own RPC reading in data/onchain/entities. It compares native SOL and liquid staking tokens, each LST at
// the same SOL per token on both sides. Stake accounts are not wallet balances, so only RPC reads them. A wallet
// Coingecko gives no answer for is "not available", never a difference.
import { readdirSync } from "node:fs";
import { ATTRIBUTION, cg } from "./lib/coingecko.ts";
import { readJson, writeJson } from "./lib/io.ts";
import { LST_MINTS, lstSolRates } from "./lib/lst.ts";

const OUT = "data/coingecko/solana-wallets.json";
const AGREE_SOL = 0.001; // dust and rounding

type Entity = {
  entity_id: string;
  fetched_at: string;
  wallets: { address: string; kind: string; sol: number }[];
  lst_holdings?: { owner: string; mint: string; amount: number }[];
};
type Balance = { token_type: string; address: string; balance: string };
export type Reading = { id: string; rpc: number; cg: number | null; rpc_at: string; cg_at: string | null };

const entities = readdirSync("data/onchain/entities")
  .sort()
  .map((f) => readJson<Entity>(`data/onchain/entities/${f}`))
  .filter((e): e is Entity => !!e);
const { rates } = await lstSolRates(Object.keys(LST_MINTS));
// an LST the site cannot value counts on neither side
const lstSol = (mint: string, amount: number) => amount * (rates.get(mint) ?? 0);
const r4 = (x: number) => Math.round(x * 1e4) / 1e4;

const wallets: Record<string, Reading> = {};
let off = false;
for (const e of entities) {
  for (const w of e.wallets.filter((x) => x.kind === "wallet")) {
    const rpc = w.sol + (e.lst_holdings ?? []).filter((t) => t.owner === w.address).reduce((a, t) => a + lstSol(t.mint, t.amount), 0);
    let read: { sol: number; at: string } | null = null;
    if (!off) {
      try {
        const { body, fetched_at } = await cg<{ data: { attributes: { balances: Balance[] } } }>(`/onchain/wallets/${w.address}/balances`, { networks: "solana" }, 6 * 3_600_000);
        const sol = body.data.attributes.balances.reduce((a, b) => a + (b.token_type === "native" ? Number(b.balance) : LST_MINTS[b.address] ? lstSol(b.address, Number(b.balance)) : 0), 0);
        read = { sol, at: fetched_at };
      } catch (err) {
        if (/40[13]/.test((err as Error).message)) off = true; // not in this API plan
      }
    }
    wallets[w.address] = { id: e.entity_id, rpc: r4(rpc), cg: read ? r4(read.sol) : null, rpc_at: e.fetched_at, cg_at: read?.at ?? null };
  }
}

const all = Object.values(wallets);
const read = all.filter((w) => w.cg !== null);
const agree = read.filter((w) => Math.abs(w.cg! - w.rpc) < AGREE_SOL).length;
writeJson(OUT, {
  fetched_at: new Date().toISOString(),
  attribution: ATTRIBUTION,
  source: "/onchain/wallets/{address}/balances?networks=solana",
  note: "Native SOL plus liquid staking tokens, each at the same SOL per token on both sides. Stake accounts are read through RPC only.",
  agree_within_sol: AGREE_SOL,
  summary: { wallets: all.length, read: read.length, agree, differ: read.length - agree },
  wallets,
});
console.log(`${all.length} Solana wallets: Coingecko read ${read.length}, ${agree} agree with RPC within ${AGREE_SOL} SOL${off ? " (endpoint not in this API plan)" : ""}`);
for (const [a, w] of Object.entries(wallets)) if (w.cg !== null && Math.abs(w.cg - w.rpc) >= AGREE_SOL) console.log(`  ${w.id} ${a}: RPC ${w.rpc}, Coingecko ${w.cg}`);
