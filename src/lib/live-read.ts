// Reads EVM and Hyperliquid holdings from the browser, the same way pipeline/fetch-evm.ts reads them each day,
// so VERIFY LIVE can re-add a holder's coins without our server. Every endpoint below is public and allows browser calls.

import { isPChain, readPChain } from "@/lib/p-chain";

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

/** Coins the browser can re-read, and the chain the check names. */
export const LIVE_EVM: Record<string, string> = {
  ethereum: "Ethereum",
  "avalanche-2": "Avalanche",
  binancecoin: "BNB Chain",
  "worldcoin-wld": "Ethereum, Optimism and World Chain",
  rain: "Arbitrum",
  tether: "Ethereum",
  "usd-coin": "Ethereum",
  hyperliquid: "Hyperliquid",
};

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** Runs fn over items, k at a time, keeping the order of the results. */
async function pool<T, R>(items: T[], k: number, fn: (x: T) => Promise<R>): Promise<R[]> {
  const out: R[] = new Array(items.length);
  let next = 0;
  await Promise.all(Array.from({ length: Math.min(k, items.length) }, async () => {
    for (let i = next++; i < items.length; i = next++) out[i] = await fn(items[i]);
  }));
  return out;
}
type Call = { method: string; params: unknown[] };

async function rpcBatch(chain: string, calls: Call[], size = 10): Promise<(string | null)[]> {
  const out: (string | null)[] = [];
  for (let i = 0; i < calls.length; i += size) {
    const body = calls.slice(i, i + size).map((c, j) => ({ jsonrpc: "2.0", id: j, ...c }));
    for (let attempt = 0; ; attempt++) {
      try {
        const res = await fetch(RPC[chain], { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body.length === 1 ? body[0] : body) });
        const json = (await res.json()) as { id: number; result?: string; error?: unknown } | { id: number; result?: string; error?: unknown }[];
        const list = Array.isArray(json) ? json : [json];
        if (list.some((r) => r.error) || list.length !== body.length) throw new Error(`${chain} RPC refused the batch`);
        out.push(...list.sort((a, b) => a.id - b.id).map((r) => r.result ?? null));
        break;
      } catch (err) {
        if (attempt >= 3) throw err;
        await sleep(800 * (attempt + 1));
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
  const info = async (type: string) => (await (await fetch("https://api.hyperliquid.xyz/info", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ type, user }) })).json()) as Record<string, unknown>;
  const spot = (await info("spotClearinghouseState")) as { balances?: { coin: string; total: string }[] };
  const stake = (await info("delegatorSummary")) as { delegated?: string; undelegated?: string; totalPendingWithdrawal?: string };
  return Number(spot.balances?.find((b) => b.coin === "HYPE")?.total ?? 0) + Number(stake.delegated ?? 0) + Number(stake.undelegated ?? 0) + Number(stake.totalPendingWithdrawal ?? 0);
}

/** Total of a coin held by these addresses right now, counted like the daily read. onRead reports progress per address. */
export async function readEvm(coin: string, addrs: string[], onRead: (done: number) => void): Promise<number> {
  const total = (...lists: number[][]) => lists.reduce((s, l) => s + l.reduce((a, b) => a + b, 0), 0);
  const step = async <T,>(p: Promise<T>, done: number) => {
    const v = await p;
    onRead(done);
    return v;
  };
  const n = addrs.length;
  switch (coin) {
    case "ethereum": {
      const [rate] = await rpcBatch("ethereum", [{ method: "eth_call", params: [{ to: TOKENS.wstETH, data: "0x035faf82" }, "latest"] }]);
      const native = await step(balances("ethereum", addrs), Math.ceil(n / 2));
      const st = await tokenBalances("ethereum", TOKENS.stETH, addrs);
      const weth = await tokenBalances("ethereum", TOKENS.WETH, addrs);
      const wst = await step(tokenBalances("ethereum", TOKENS.wstETH, addrs), n);
      return total(native, st, weth, wst.map((w) => w * units(rate)));
    }
    case "avalanche-2": {
      // C-Chain wallets on the RPC, P-Chain addresses and validators on Avalanche's public P-Chain APIs
      const c = addrs.filter((a) => !isPChain(a));
      const p = addrs.filter(isPChain);
      const onC = await step(balances("avalanche", c), c.length);
      return total(onC, p.length ? await step(readPChain(p), n) : []);
    }
    case "binancecoin":
      return total(await step(balances("bnb", addrs), n));
    case "worldcoin-wld": {
      const a = await step(tokenBalances("ethereum", TOKENS.WLD_ETH, addrs), Math.ceil(n / 3));
      const b = await step(tokenBalances("optimism", TOKENS.WLD_OP, addrs), Math.ceil((2 * n) / 3));
      return total(a, b, await step(tokenBalances("worldchain", TOKENS.WLD_WORLD, addrs), n));
    }
    case "rain":
      return total(await step(tokenBalances("arbitrum", TOKENS.RAIN_ARB, addrs), n));
    case "tether":
      return total(await step(tokenBalances("ethereum", TOKENS.USDT, addrs, 6), n));
    case "usd-coin":
      return total(await step(tokenBalances("ethereum", TOKENS.USDC, addrs, 6), n));
    case "hyperliquid": {
      // per address: HyperCore spot and staking, then HYPE and kHYPE on HyperEVM (one call each, the node takes no batches)
      let done = 0;
      const parts = await pool(addrs, 4, async (a) => {
        const v = (await hyperliquid(a)) + (await balances("hyperevm", [a], 1))[0] + (await tokenBalances("hyperevm", TOKENS.kHYPE, [a], 18, 1))[0];
        onRead(++done);
        return v;
      });
      // kHYPE (Kinetiq staked HYPE) counted one for one, as in the daily read
      return parts.reduce((x, y) => x + y, 0);
    }
    default:
      throw new Error(`no live source for ${coin}`);
  }
}
