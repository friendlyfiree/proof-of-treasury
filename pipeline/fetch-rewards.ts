// Staking income: the inflation rewards Solana paid each holder's stake accounts, per epoch (getInflationReward).
// Keeps the last 10 completed epochs in data/onchain/rewards.json and reads only epochs not stored yet. The rate a year
// is simple, not compounded: reward / stake, scaled from the epoch's own length to a year. MEV tips are not included.
import { readdirSync } from "node:fs";
import { readJson, writeJson } from "./lib/io.ts";
import { rpc } from "./lib/solana.ts";

const OUT = "data/onchain/rewards.json";
const TIMES = "data/onchain/epoch-times.json";
const KEEP = 10;
const BATCH = 100;
const SLOTS_PER_EPOCH = 432_000; // mainnet, no warm-up
const YEAR_S = 365.25 * 86_400;
const FOREVER = 100 * 365 * 86_400_000;

type Reward = { epoch: number; amount: number; postBalance: number } | null;
type Holder = { sol: number; stake: number; accounts: number; paid: number; rate: number | null };
type Epoch = { epoch: number; start: string; seconds: number; holders: Record<string, Holder> };

const stored = readJson<{ epochs: Epoch[] }>(OUT)?.epochs ?? [];
const times = readJson<Record<string, number>>(TIMES) ?? {};

/** Unix time of an epoch's first block: its first slot, or the next one when that slot was skipped. */
async function epochStart(epoch: number): Promise<number> {
  if (times[epoch]) return times[epoch];
  for (let slot = epoch * SLOTS_PER_EPOCH; slot < epoch * SLOTS_PER_EPOCH + 50; slot++) {
    const t = await rpc<number | null>("getBlockTime", [slot], FOREVER).catch(() => null);
    if (t) return (times[epoch] = t);
  }
  throw new Error(`no block time for the start of epoch ${epoch}`);
}

const holders = readdirSync("data/onchain/entities")
  .sort()
  .map((f) => readJson<{ entity_id: string; stake_accounts: { address: string }[] }>(`data/onchain/entities/${f}`)!)
  .map((e) => ({ id: e.entity_id, accounts: e.stake_accounts.map((s) => s.address) }));
const all = holders.flatMap((h) => h.accounts);

const { epoch: current } = await rpc<{ epoch: number }>("getEpochInfo", [], 60_000);
const have = new Set(stored.map((e) => e.epoch));
const wanted = Array.from({ length: KEEP }, (_, i) => current - 1 - i).filter((e) => !have.has(e));

const fresh: Epoch[] = [];
for (const epoch of wanted) {
  const paid = new Map<string, NonNullable<Reward>>();
  for (let i = 0; i < all.length; i += BATCH) {
    const batch = all.slice(i, i + BATCH);
    const rewards = await rpc<Reward[]>("getInflationReward", [batch, { epoch }], FOREVER);
    rewards.forEach((r, j) => r && paid.set(batch[j], r));
  }
  const seconds = (await epochStart(epoch + 1)) - (await epochStart(epoch));
  const byHolder: Record<string, Holder> = {};
  for (const h of holders) {
    const mine = h.accounts.map((a) => paid.get(a)).filter((r): r is NonNullable<Reward> => !!r);
    const sol = mine.reduce((a, r) => a + r.amount, 0) / 1e9;
    const stake = mine.reduce((a, r) => a + r.postBalance - r.amount, 0) / 1e9;
    byHolder[h.id] = {
      sol: Math.round(sol * 1e4) / 1e4,
      stake: Math.round(stake * 1e4) / 1e4,
      accounts: h.accounts.length,
      paid: mine.length,
      rate: stake > 0 ? Math.round((sol / stake) * (YEAR_S / seconds) * 1e6) / 1e6 : null,
    };
  }
  fresh.push({ epoch, start: new Date((await epochStart(epoch)) * 1000).toISOString(), seconds, holders: byHolder });
  console.log(`epoch ${epoch}: ${paid.size} of ${all.length} stake accounts paid, ${Math.round(fresh.at(-1)!.seconds / 360) / 10} h long`);
}

const epochs = [...fresh, ...stored].sort((a, b) => b.epoch - a.epoch).slice(0, KEEP);
writeJson(TIMES, Object.fromEntries(Object.entries(times).sort(([a], [b]) => Number(a) - Number(b))));
writeJson(OUT, {
  note: "Inflation rewards Solana paid to each holder's current stake accounts, per completed epoch. MEV tips are not included. rate: simple, a year, from the epoch's own length.",
  source: "getInflationReward, getBlockTime of each epoch's first block",
  fetched_at: new Date().toISOString(),
  epochs,
});
const last = epochs[0];
if (last) {
  const top = Object.entries(last.holders).filter(([, h]) => h.sol > 0).sort((a, b) => b[1].sol - a[1].sol);
  console.log(`epoch ${last.epoch}: ${top.map(([id, h]) => `${id} +${h.sol.toFixed(1)} SOL (${((h.rate ?? 0) * 100).toFixed(2)}%)`).join(", ")}`);
}
