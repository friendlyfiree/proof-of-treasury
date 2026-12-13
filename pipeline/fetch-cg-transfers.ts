// Transfers of every attributed Solana wallet from Coingecko's /onchain/networks/solana/wallets/{address}/transfers:
// the last 7 days each run (30 on the first), up to 3 pages a wallet, kept as a rolling 30-day file. Only public
// facts: hash, time, direction, token, amount, our wallet and the counterparty address. Native SOL under 0.01 and
// tokens the site cannot price (anything but SOL and the known liquid staking tokens) are dropped.
// Compares the SOL of each transaction both sources have with the Solana RPC flow events (data/onchain/flows.json)
// and notes differences in status.json. Writes data/coingecko/transfers.json; a failed run keeps the last good file.
import { readdirSync } from "node:fs";
import { ATTRIBUTION, cg, coingeckoPlan } from "./lib/coingecko.ts";
import { readJson, writeJson } from "./lib/io.ts";
import { LST_MINTS } from "./lib/lst.ts";
import { stepNote } from "./lib/step-notes.ts";

const OUT = "data/coingecko/transfers.json";
const WINDOW_DAYS = 30;
const RECENT_DAYS = 7;
const PAGES = 3;
const WORKERS = 5;
const NATIVE = "11111111111111111111111111111111";
const MIN_NATIVE = 0.01;
const PATH = "/onchain/networks/solana/wallets/{address}/transfers";

/** One transfer as stored: sol is the amount in SOL (a liquid staking token at its SOL per token). */
export type CgTransfer = {
  id: string;
  hash: string;
  time: number;
  direction: "in" | "out";
  token: string;
  symbol: string;
  amount: number;
  sol: number;
  wallet: string;
  counterparty: string;
  entity: string;
};
type File = { fetched_at: string; window_days: number; wallets: number; read: number; transfers: CgTransfer[] };
type Raw = { id: string; attributes: { tx_hash: string; direction: "in" | "out"; token_address: string; amount: string; block_timestamp: string; from_address: string; to_address: string; symbol: string } };
type Entity = { entity_id: string; wallets: { address: string; kind: string }[]; lst_holdings?: { mint: string; sol_per_token: number | null }[] };

if (coingeckoPlan === "demo") {
  stepNote("coingecko_transfers", "skipped: needs a paid plan");
  console.log("Coingecko wallet transfers need a paid plan: skipped, the last file stays.");
  process.exit(0);
}

const entities = readdirSync("data/onchain/entities")
  .filter((f) => f.endsWith(".json"))
  .map((f) => readJson<Entity>(`data/onchain/entities/${f}`)!)
  .filter(Boolean);
const owner = new Map<string, string>();
const rate = new Map<string, number>();
for (const e of entities) {
  for (const w of e.wallets) if (w.kind === "wallet") owner.set(w.address, e.entity_id);
  for (const t of e.lst_holdings ?? []) if (t.sol_per_token) rate.set(t.mint, t.sol_per_token);
}
const wallets = [...owner.keys()];

const prev = readJson<File>(OUT);
const now = Date.now();
const from = Math.floor((now - (prev ? RECENT_DAYS : WINDOW_DAYS) * 86_400_000) / 1000);
const to = Math.floor(now / 1000);

let read = 0;
let failed = 0;
const fresh: CgTransfer[] = [];

async function wallet(address: string): Promise<void> {
  let cursor: string | null = null;
  for (let page = 0; page < PAGES; page++) {
    const params: Record<string, string> = { from: String(from), to: String(to), per_page: "300", ...(cursor ? { cursor } : {}) };
    const { body } = await cg<{ data: Raw[]; meta?: { next_cursor?: string | null } }>(`/onchain/networks/solana/wallets/${address}/transfers`, params, 30 * 60_000);
    for (const d of body.data) {
      const a = d.attributes;
      const native = a.token_address === NATIVE;
      const symbol = native ? "SOL" : LST_MINTS[a.token_address];
      if (!symbol) continue; // a token the site cannot price
      const amount = Number(a.amount);
      if (!(amount > 0) || (native && amount < MIN_NATIVE)) continue;
      fresh.push({
        id: d.id,
        hash: a.tx_hash,
        time: Date.parse(a.block_timestamp),
        direction: a.direction,
        token: a.token_address,
        symbol,
        amount,
        sol: native ? amount : amount * (rate.get(a.token_address) ?? 1),
        wallet: address,
        counterparty: a.direction === "in" ? a.from_address : a.to_address,
        entity: owner.get(address)!,
      });
    }
    cursor = body.meta?.next_cursor ?? null;
    if (!cursor) break;
  }
  read++;
}

const queue = [...wallets];
await Promise.all(
  Array.from({ length: WORKERS }, async () => {
    for (let w = queue.shift(); w; w = queue.shift()) {
      try {
        await wallet(w);
      } catch (err) {
        failed++;
        if (failed <= 3) console.log(`${w.slice(0, 6)}: ${(err as Error).message.slice(0, 120)}`);
      }
    }
  }),
);

if (!read) {
  stepNote("coingecko_transfers", `failed: no wallet read (${failed} errors), the last file stays`);
  console.log("No wallet read, keeping the previous file.");
  process.exitCode = 1;
} else {
  // rolling window: keep earlier rows of wallets this run did not reach, replace the rest
  const cutoff = now - WINDOW_DAYS * 86_400_000;
  const byId = new Map<string, CgTransfer>();
  for (const t of prev?.transfers ?? []) if (t.time >= cutoff && owner.has(t.wallet)) byId.set(t.id, t);
  for (const t of fresh) byId.set(t.id, t);
  const transfers = [...byId.values()].sort((a, b) => b.time - a.time);

  // like with like: the SOL each transaction moved for a holder, by Coingecko and by the RPC flow events
  const flows = readJson<{ events: { sig: string; fund: string; type: string; sol: number }[] }>("data/onchain/flows.json");
  const mine = (e: string, a: string) => owner.get(a) === e;
  const net = new Map<string, number>();
  for (const t of transfers) {
    if (t.token !== NATIVE || mine(t.entity, t.counterparty)) continue;
    const k = `${t.entity}:${t.hash}`;
    net.set(k, (net.get(k) ?? 0) + (t.direction === "in" ? t.amount : -t.amount));
  }
  const differ: string[] = [];
  let both = 0;
  for (const e of flows?.events ?? []) {
    if (e.type !== "IN" && e.type !== "OUT") continue;
    const n = net.get(`${e.fund}:${e.sig}`);
    if (n === undefined) continue;
    both++;
    const rpc = e.type === "IN" ? e.sol : -e.sol;
    if (Math.abs(n - rpc) > 0.01) differ.push(`${e.fund} ${e.sig.slice(0, 8)}: Coingecko ${n.toFixed(2)}, RPC ${rpc.toFixed(2)}`);
  }

  writeJson(OUT, {
    attribution: ATTRIBUTION,
    source: `${PATH}?from={unix}&to={unix}&per_page=300`,
    note: "Transfers of attributed Solana wallets, native SOL and liquid staking tokens, last 30 days. Public facts only.",
    fetched_at: new Date(now).toISOString(),
    window_days: WINDOW_DAYS,
    wallets: wallets.length,
    read,
    transfers,
  });
  stepNote("coingecko_transfers", { wallets: wallets.length, read, failed, transfers: transfers.length, new_window_days: prev ? RECENT_DAYS : WINDOW_DAYS });
  stepNote("transfer_differences", differ.length ? { compared: both, differ: differ.length, first: differ.slice(0, 5) } : { compared: both, differ: 0 });
  console.log(`Coingecko transfers: ${read} of ${wallets.length} wallets read, ${transfers.length} transfers kept; ${both} transactions in both sources, ${differ.length} differ.`);
}
