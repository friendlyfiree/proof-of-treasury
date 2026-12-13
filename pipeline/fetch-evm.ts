// ETH, AVAX, BNB, WLD, HYPE, RAIN, USDT and USDC held by the ETFs, treasury companies and governments in data/registry/evm/,
// read from public RPC endpoints and the Hyperliquid API, next to what each one discloses.
// Writes data/onchain/evm.json (one row per entity and coin) and appends to data/onchain/evm-history.json.
// Disclosed: Coingecko /public_treasury holdings (data/coingecko/mnav.json) for companies, issuer
// figures copied by hand into data/etf/crosschain-manual.json ("<entity_id>:<coin>") for ETFs.
// AVAX on the P-Chain is read for the addresses and validators listed in the registry. Not read yet: ETH staked on the beacon chain.
import { existsSync, readdirSync } from "node:fs";
import { fetchRetry } from "./lib/http.ts";
import { isoDay, readJson, writeJson } from "./lib/io.ts";
import type { RegistryEntity } from "./lib/registry.ts";
import { cg, coingeckoPlan } from "./lib/coingecko.ts";
import { stepNote } from "./lib/step-notes.ts";
import { readPChain } from "../src/lib/p-chain.ts";

const DIR = "data/registry/evm";
const OUT = "data/onchain/evm.json";
const HISTORY = "data/onchain/evm-history.json";
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

const RPC: Record<string, string> = {
  ethereum: "https://ethereum-rpc.publicnode.com",
  avalanche: "https://avalanche-c-chain-rpc.publicnode.com",
  bnb: "https://bsc-rpc.publicnode.com",
  optimism: "https://optimism-rpc.publicnode.com",
  worldchain: "https://worldchain-mainnet.g.alchemy.com/public",
  hyperevm: "https://rpc.hyperliquid.xyz/evm",
  arbitrum: "https://arbitrum-one-rpc.publicnode.com",
};
const TOKENS = {
  stETH: "0xae7ab96520DE3A18E5e111B5EaAB095312D7fE84",
  wstETH: "0x7f39C581F595B53c5cb19bD0b3f8dA6c935E2Ca0",
  WETH: "0xC02aaA39b223FE8D0A0e5C4F27eAD9083C756Cc2",
  WLD_ETH: "0x163f8C2467924be0ae7B5347228CABF260318753",
  WLD_OP: "0xdC6fF44d5d932Cbd77B52E5612Ba0529DC6226F1",
  WLD_WORLD: "0x2cFc85d8E48F8EAB294be644d9E25C3030863003",
  USDT: "0xdAC17F958D2ee523a2206206994597C13D831ec7",
  USDC: "0xA0b86991c6218b36c1d19D4a2e9Eb0cE3606eB48",
  RAIN_ARB: "0x25118290e6a5f4139381d072181157035864099d",
  kHYPE: "0xfd739d4e423301ce9385c1fb8850539d657c296d",
};

type Call = { method: string; params: unknown[] };

async function rpcBatch(chain: string, calls: Call[], size = 20): Promise<(string | null)[]> {
  const out: (string | null)[] = [];
  for (let i = 0; i < calls.length; i += size) {
    const body = calls.slice(i, i + size).map((c, j) => ({ jsonrpc: "2.0", id: j, ...c }));
    for (let attempt = 0; ; attempt++) {
      try {
        const res = await fetch(RPC[chain], { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body.length === 1 ? body[0] : body), signal: AbortSignal.timeout(30_000) });
        const json = (await res.json()) as { id: number; result?: string; error?: unknown } | { id: number; result?: string; error?: unknown }[];
        const list = Array.isArray(json) ? json : [json];
        if (list.some((r) => r.error) || list.length !== body.length) throw new Error(`${chain}: ${JSON.stringify(list.find((r) => r.error)?.error ?? "short batch").slice(0, 120)}`);
        out.push(...list.sort((a, b) => a.id - b.id).map((r) => r.result ?? null));
        break;
      } catch (err) {
        if (attempt >= 3) throw err;
        await sleep(1500 * (attempt + 1));
      }
    }
  }
  return out;
}

const units = (hex: string | null, decimals = 18) => (hex && hex !== "0x" ? Number(BigInt(hex)) / 10 ** decimals : 0);
const balances = async (chain: string, addrs: string[], size?: number) => (await rpcBatch(chain, addrs.map((a) => ({ method: "eth_getBalance", params: [a, "latest"] })), size)).map((h) => units(h));
const tokenBalances = async (chain: string, token: string, addrs: string[], decimals = 18, size?: number) =>
  (await rpcBatch(chain, addrs.map((a) => ({ method: "eth_call", params: [{ to: token, data: `0x70a08231${a.slice(2).toLowerCase().padStart(64, "0")}` }, "latest"] })), size)).map((h) => units(h, decimals));

async function hyperliquid(user: string): Promise<number> {
  const info = async (type: string) =>
    (await (await fetchRetry("https://api.hyperliquid.xyz/info", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ type, user }) })).json()) as Record<string, unknown>;
  const spot = (await info("spotClearinghouseState")) as { balances?: { coin: string; total: string }[] };
  const stake = (await info("delegatorSummary")) as { delegated?: string; undelegated?: string; totalPendingWithdrawal?: string };
  return Number(spot.balances?.find((b) => b.coin === "HYPE")?.total ?? 0) + Number(stake.delegated ?? 0) + Number(stake.undelegated ?? 0) + Number(stake.totalPendingWithdrawal ?? 0);
}

/** Amount of a coin held by each address, summed over the places it can sit. */
async function read(coin: string, addrs: string[]): Promise<number[]> {
  const sum = (...lists: number[][]) => addrs.map((_, i) => lists.reduce((a, l) => a + l[i], 0));
  switch (coin) {
    case "ethereum": {
      const [rate] = await rpcBatch("ethereum", [{ method: "eth_call", params: [{ to: TOKENS.wstETH, data: "0x035faf82" }, "latest"] }]);
      const wst = await tokenBalances("ethereum", TOKENS.wstETH, addrs);
      return sum(await balances("ethereum", addrs), await tokenBalances("ethereum", TOKENS.stETH, addrs), await tokenBalances("ethereum", TOKENS.WETH, addrs), wst.map((w) => w * units(rate)));
    }
    case "avalanche-2":
      return balances("avalanche", addrs);
    case "binancecoin":
      return balances("bnb", addrs);
    case "worldcoin-wld":
      return sum(await tokenBalances("ethereum", TOKENS.WLD_ETH, addrs), await tokenBalances("optimism", TOKENS.WLD_OP, addrs), await tokenBalances("worldchain", TOKENS.WLD_WORLD, addrs));
    case "rain":
      return tokenBalances("arbitrum", TOKENS.RAIN_ARB, addrs);
    case "tether":
      return tokenBalances("ethereum", TOKENS.USDT, addrs, 6);
    case "usd-coin":
      return tokenBalances("ethereum", TOKENS.USDC, addrs, 6);
    case "hyperliquid": {
      const core: number[] = [];
      for (const a of addrs) {
        core.push(await hyperliquid(a));
        await sleep(200);
      }
      // kHYPE (Kinetiq staked HYPE) counted one for one: it redeems for a little more, so this is a floor
      return sum(core, await balances("hyperevm", addrs, 1), await tokenBalances("hyperevm", TOKENS.kHYPE, addrs, 18, 1));
    }
    default:
      throw new Error(`no on-chain source for ${coin}`);
  }
}

// Coingecko first: Coingecko's on-chain wallet balances API (/onchain/wallets/{address}/balances), summed the same way
// per coin, is the reading of record for the coins in CG_READ; the public EVM RPC reading is the check. When Coingecko
// has no reading for an address, or the two differ by more than rounding, the RPC reading counts for it and the
// difference goes to data/status.json. Other coins (HYPE) come from their own sources. Off on a Demo key.
type CgBalance = { network: string; address: string; token_type: string; balance: string | null; balance_raw: string; decimals: number };
const NATIVE = "native";
const CG_READ: Record<string, { network: string; token: string; factor?: "wst" }[]> = {
  ethereum: [
    { network: "eth", token: NATIVE },
    { network: "eth", token: TOKENS.stETH },
    { network: "eth", token: TOKENS.WETH },
    { network: "eth", token: TOKENS.wstETH, factor: "wst" },
  ],
  tether: [{ network: "eth", token: TOKENS.USDT }],
  "usd-coin": [{ network: "eth", token: TOKENS.USDC }],
  "worldcoin-wld": [
    { network: "eth", token: TOKENS.WLD_ETH },
    { network: "optimism", token: TOKENS.WLD_OP },
    { network: "world-chain", token: TOKENS.WLD_WORLD },
  ],
  binancecoin: [{ network: "bsc", token: NATIVE }],
  "avalanche-2": [{ network: "avax", token: NATIVE }],
  rain: [{ network: "arbitrum", token: TOKENS.RAIN_ARB }],
};
let cgOff = coingeckoPlan === "demo";
const cgWallets = new Map<string, CgBalance[] | null>();
async function cgWallet(address: string, networks: string[]): Promise<CgBalance[] | null> {
  if (cgOff) return null;
  if (!cgWallets.has(address)) {
    try {
      const { body } = await cg<{ data: { attributes: { balances: CgBalance[] } } }>(`/onchain/wallets/${address}/balances`, { networks: networks.join(",") }, 6 * 3_600_000);
      cgWallets.set(address, body.data.attributes.balances);
    } catch (err) {
      if (/\b40[13]\b/.test((err as Error).message)) cgOff = true; // endpoint not in this plan; a 404 is one address only
      cgWallets.set(address, null);
    }
  }
  return cgWallets.get(address)!;
}
/** Coingecko's reading of each address for one coin, null where it has none. */
async function cgRead(coin: string, addrs: string[], networks: string[], wstRate: number): Promise<(number | null)[]> {
  const want = CG_READ[coin];
  const out: (number | null)[] = [];
  for (const a of addrs) {
    const list = want ? await cgWallet(a, networks) : null;
    if (!want || !list) {
      out.push(null);
      continue;
    }
    let total = 0;
    for (const w of want) {
      const hit = list.find((b) => b.network === w.network && (w.token === NATIVE ? b.token_type === "native" : b.address.toLowerCase() === w.token.toLowerCase()));
      const n = hit ? (hit.balance != null ? Number(hit.balance) : Number(hit.balance_raw) / 10 ** hit.decimals) : 0;
      if (Number.isFinite(n)) total += n * (w.factor === "wst" ? wstRate : 1);
    }
    out.push(total);
  }
  return out;
}
// Two readings agree within rounding: 0.01 of a native coin, 0.000001 of a token.
const TOKEN_COINS = new Set(["tether", "usd-coin", "worldcoin-wld", "rain"]);
const differences: { entity: string; coin: string; address: string; rpc: number; coingecko: number }[] = [];

const mnav = readJson<{ fetched_at: string; companies: { id: string; holdings: { coin: string; amount: number }[] }[]; governments?: { id: string; holdings: { coin: string; amount: number }[] }[] }>("data/coingecko/mnav.json");
const cgEntities = [...(mnav?.companies ?? []), ...(mnav?.governments ?? [])];
// issuer figures: read automatically (fetch-etps.ts) or copied by hand; the automatic one wins when both exist
const manual = {
  ...(readJson<{ entries: Record<string, { amount: number; as_of: string; source_url: string; via?: string }> }>("data/etf/crosschain-manual.json")?.entries ?? {}),
  ...(readJson<{ entries: Record<string, { amount: number; as_of: string; source_url: string; via?: string }> }>("data/etf/crosschain-issuer.json")?.entries ?? {}),
};

function disclosed(e: RegistryEntity, coin: string) {
  const amount = e.coingecko_entity_id ? cgEntities.find((c) => c.id === e.coingecko_entity_id)?.holdings.find((h) => h.coin === coin)?.amount : undefined;
  if (amount) return { amount, as_of: mnav!.fetched_at.slice(0, 10), source: "coingecko" as const, source_url: null };
  const m = manual[`${e.entity_id}:${coin}`];
  return m ? { amount: m.amount, as_of: m.as_of, source: "issuer" as const, source_url: m.source_url, ...(m.via ? { via: m.via } : {}) } : null;
}

const rows = [];
const problems: string[] = [];
const [wstHex] = await rpcBatch("ethereum", [{ method: "eth_call", params: [{ to: TOKENS.wstETH, data: "0x035faf82" }, "latest"] }]);
const wstRate = units(wstHex);
for (const f of existsSync(DIR) ? readdirSync(DIR).filter((f) => f.endsWith(".json")) : []) {
  const e = readJson<RegistryEntity>(`${DIR}/${f}`)!;
  const addrs = e.wallets.map((w) => w.address);
  for (const coin of e.coins ?? []) {
    try {
      const rpcAmounts = await read(coin, addrs);
      const d = disclosed(e, coin);
      const networks = [...new Set((e.coins ?? []).flatMap((c) => (CG_READ[c] ?? []).map((w) => w.network)))];
      const cgAmounts = networks.length ? await cgRead(coin, addrs, networks, wstRate) : addrs.map(() => null);
      const tol = TOKEN_COINS.has(coin) ? 0.000001 : 0.01;
      // per address: the Coingecko reading when RPC agrees with it, else the RPC reading
      const picked = addrs.map((address, i) => {
        const rpc = rpcAmounts[i];
        const g = cgAmounts[i];
        const agrees = g !== null && Math.abs(g - rpc) <= tol;
        if (g !== null && !agrees) differences.push({ entity: e.entity_id, coin, address, rpc, coingecko: g });
        const reason = agrees ? null : g !== null ? "differs from Coingecko" : CG_READ[coin] ? (cgOff ? "Coingecko wallet balances not available on this plan" : "no Coingecko reading") : "not covered by Coingecko";
        return { address, amount: agrees ? g! : rpc, source: agrees ? ("coingecko" as const) : ("rpc" as const), reason, rpc, coingecko: g };
      });
      // AVAX on the P-Chain: the addresses and validators the holder's C-Chain wallets staked through, read from Avalanche's
      // public APIs (Coingecko reads the C-Chain only)
      const pIds = coin === "avalanche-2" ? (e.p_chain ?? []) : [];
      const pAmounts = pIds.length ? await readPChain(pIds.map((p) => p.id)) : [];
      const all: { address: string; amount: number; source: "coingecko" | "rpc" | "p-chain"; reason: string | null; rpc: number; coingecko: number | null; note?: string }[] = [
        ...picked,
        ...pIds.map((p, i) => ({ address: p.id, amount: pAmounts[i], source: "p-chain" as const, reason: null, rpc: pAmounts[i], coingecko: null, note: p.note })),
      ];
      const amounts = all.map((p) => p.amount);
      const onchain = amounts.reduce((a, b) => a + b, 0);
      const cgAmount = cgAmounts.every((g) => g !== null) && cgAmounts.length ? cgAmounts.reduce((a, g) => a + g!, 0) : null;
      rows.push({
        id: e.entity_id,
        name: e.name,
        kind: e.kind,
        ticker: e.ticker,
        coingecko_entity_id: e.coingecko_entity_id,
        coin,
        disclosed: d,
        onchain,
        coverage: d ? onchain / d.amount : null,
        addresses: all.sort((a, b) => b.amount - a.amount),
        coingecko_wallets: cgAmount,
        reading: { coingecko: picked.filter((p) => p.source === "coingecko").length, rpc: picked.filter((p) => p.source === "rpc").length },
      });
    } catch (err) {
      problems.push(`${e.entity_id} ${coin}: ${(err as Error).message}`);
    }
  }
}

if (!rows.length) {
  console.log("No EVM balances fetched, keeping the previous file.");
  process.exit(0);
}
const key = (r: { id: string; coin: string }) => `${r.id}:${r.coin}`;
const prev = readJson<{ entities: (typeof rows)[number][] }>(OUT);
for (const p of prev?.entities ?? []) if (!rows.some((r) => key(r) === key(p))) rows.push(p);

writeJson(OUT, {
  note: "Balances of attributed EVM addresses: ETH (with stETH, wstETH and WETH) on Ethereum, AVAX on the C-Chain and, for the addresses and validators listed in the registry, on the P-Chain, BNB on BNB Chain, WLD on Ethereum, Optimism and World Chain, HYPE on Hyperliquid (spot and staking) and HyperEVM (with kHYPE counted one for one), RAIN on Arbitrum, USDT and USDC on Ethereum. ETH staked on the beacon chain is not read yet.",
  fetched_at: new Date().toISOString(),
  entities: rows,
});

const day = isoDay(Date.now());
const history = readJson<Record<string, [string, number, number | null][]>>(HISTORY) ?? {};
for (const r of rows) {
  const points = (history[key(r)] ?? []).filter((p) => p[0] !== day);
  points.push([day, Math.round(r.onchain * 1e6) / 1e6, r.disclosed?.amount ?? null]);
  history[key(r)] = points;
}
writeJson(HISTORY, history);

console.log(`EVM: ${rows.length} entity and coin rows.`);
for (const r of rows) console.log(`- ${r.id} ${r.coin}: ${Math.round(r.onchain).toLocaleString("en-US")} on-chain${r.coingecko_wallets != null ? ` (Coingecko wallets ${Math.round(r.coingecko_wallets).toLocaleString("en-US")})` : ""}${r.disclosed ? `, ${Math.round(r.disclosed.amount).toLocaleString("en-US")} disclosed (${((r.coverage ?? 0) * 100).toFixed(1)}%)` : ""}`);
if (problems.length) console.log(`Problems (${problems.length}):\n- ${problems.join("\n- ")}`);
const byCg = rows.reduce((a, r) => a + ((r as { reading?: { coingecko: number } }).reading?.coingecko ?? 0), 0);
stepNote("coingecko_wallets", cgOff && !byCg ? "skipped: Coingecko wallet balances need a paid plan" : { addresses_read_by_coingecko: byCg });
if (differences.length) stepNote("reading_differences", differences.slice(0, 50));
for (const d of differences) console.log(`  ${d.entity} ${d.coin} ${d.address}: RPC ${d.rpc}, Coingecko ${d.coingecko}`);
