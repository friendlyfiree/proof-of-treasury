// Transfers of attributed ETFs, treasury companies and governments across chains, netted per entity so
// moves between an entity's own addresses cancel out. Shared by pipeline/fetch-transfers.ts (every
// address, daily), /api/live (the most active addresses, every few seconds) and the live feed.

export type Chain = "solana" | "bitcoin" | "ethereum" | "arbitrum" | "avalanche";
export type Transfer = { chain: Chain; coin: string; id: string; type: "IN" | "OUT"; amount: number; time: number; tx: string; pending?: boolean };
export type TransferEntity = { name: string; ticker: string | null; kind: "etf" | "treasury_company" | "government" };

/** Smaller transfers are left out of the feed (dust, fees, test sends). */
export const MIN_USD = 1000;
export const LIVE_POLL_SECONDS = 10;

export const TX_URL: Record<Chain, (tx: string) => string> = {
  solana: (t) => `https://solscan.io/tx/${t}`,
  bitcoin: (t) => `https://mempool.space/tx/${t}`,
  ethereum: (t) => `https://etherscan.io/tx/${t}`,
  arbitrum: (t) => `https://arbiscan.io/tx/${t}`,
  avalanche: (t) => `https://snowtrace.io/tx/${t}`,
};
export const transferKey = (t: Transfer) => `${t.chain}:${t.tx}:${t.id}:${t.coin}`;
/** Registry ids are unique per registry (Solana, Bitcoin, EVM), so entity details are keyed by both. */
export const entityKey = (chain: Chain, id: string) => `${chain === "solana" || chain === "bitcoin" ? chain : "evm"}:${id}`;

const add = (net: Map<string, number>, k: string, v: number) => net.set(k, (net.get(k) ?? 0) + v);
function toTransfers(net: Map<string, number>, meta: (k: string) => Omit<Transfer, "id" | "coin" | "type" | "amount">): Transfer[] {
  const out: Transfer[] = [];
  for (const [k, v] of net) {
    if (Math.abs(v) < 1e-9) continue;
    const [id, coin] = k.split("|");
    out.push({ ...meta(k), id, coin, type: v > 0 ? "IN" : "OUT", amount: Math.abs(v) });
  }
  return out;
}

// Bitcoin: an Esplora transaction.
export type BtcTx = {
  txid: string;
  status: { confirmed: boolean; block_time?: number };
  vin: { prevout: { scriptpubkey_address?: string; value: number } | null }[];
  vout: { scriptpubkey_address?: string; value: number }[];
};

/** owner: Bitcoin address -> entity id. */
export function btcTransfers(tx: BtcTx, owner: Map<string, string>, now = Date.now()): Transfer[] {
  const net = new Map<string, number>();
  for (const i of tx.vin) {
    const id = i.prevout?.scriptpubkey_address && owner.get(i.prevout.scriptpubkey_address);
    if (id) add(net, `${id}|bitcoin`, -i.prevout!.value / 1e8);
  }
  for (const o of tx.vout) {
    const id = o.scriptpubkey_address && owner.get(o.scriptpubkey_address);
    if (id) add(net, `${id}|bitcoin`, o.value / 1e8);
  }
  const confirmed = tx.status.confirmed && tx.status.block_time;
  return toTransfers(net, () => ({ chain: "bitcoin", tx: tx.txid, time: confirmed ? tx.status.block_time! * 1000 : now, ...(confirmed ? {} : { pending: true }) }));
}

// EVM chains: Ethereum through the Blockscout API (no key needed), Arbitrum through Coingecko's on-chain transfers.
export const BLOCKSCOUT = { ethereum: "https://eth.blockscout.com/api/v2" } as const;
/** Routescan's free Etherscan-style API: Avalanche C-Chain (native AVAX), and Ethereum when Blockscout is down. */
export const ROUTESCAN = {
  avalanche: "https://api.routescan.io/v2/network/mainnet/evm/43114/etherscan/api",
  ethereum: "https://api.routescan.io/v2/network/mainnet/evm/1/etherscan/api",
} as const;
export type EvmChain = "ethereum" | "arbitrum" | "avalanche";
const NATIVE_COIN: Record<EvmChain, string | null> = { ethereum: "ethereum", avalanche: "avalanche-2", arbitrum: null };
/** Tokens counted per chain (lowercase address); anything else, such as airdropped spam, is ignored. wstETH counts as ETH at its stETH rate. */
export const EVM_TOKENS: Partial<Record<EvmChain, Record<string, { coin: string; decimals: number; wst?: boolean }>>> = {
  ethereum: {
    "0xae7ab96520de3a18e5e111b5eaab095312d7fe84": { coin: "ethereum", decimals: 18 }, // stETH
    "0xc02aaa39b223fe8d0a0e5c4f27ead9083c756cc2": { coin: "ethereum", decimals: 18 }, // WETH
    "0x7f39c581f595b53c5cb19bd0b3f8da6c935e2ca0": { coin: "ethereum", decimals: 18, wst: true }, // wstETH
    "0xdac17f958d2ee523a2206206994597c13d831ec7": { coin: "tether", decimals: 6 },
    "0xa0b86991c6218b36c1d19d4a2e9eb0ce3606eb48": { coin: "usd-coin", decimals: 6 },
    "0x163f8c2467924be0ae7b5347228cabf260318753": { coin: "worldcoin-wld", decimals: 18 },
  },
  arbitrum: { "0x25118290e6a5f4139381d072181157035864099d": { coin: "rain", decimals: 18 } },
};
/** Which chain an entity's EVM addresses are read on for transfers, from the coins it holds. */
export const EVM_CHAIN_OF: Record<string, EvmChain> = { ethereum: "ethereum", tether: "ethereum", "usd-coin": "ethereum", "worldcoin-wld": "ethereum", rain: "arbitrum", "avalanche-2": "avalanche" };

export type BsTx = { hash: string; timestamp: string; from: { hash: string }; to: { hash: string } | null; value: string; result?: string; status?: string };
export type BsTokenTransfer = {
  transaction_hash: string;
  timestamp: string;
  from: { hash: string };
  to: { hash: string };
  total: { value: string; decimals: string | null } | null;
  token: { address_hash?: string; address?: string };
};
const units = (v: string, decimals: number) => Number(BigInt(v)) / 10 ** decimals;

/** owner: lowercase EVM address -> entity id. */
export function evmTransfers(chain: EvmChain, txs: BsTx[], tokens: BsTokenTransfer[], owner: Map<string, string>, wstRate = 1): Transfer[] {
  const net = new Map<string, number>();
  const time = new Map<string, number>();
  const leg = (hash: string, ts: string, from: string, to: string | undefined, coin: string, amount: number) => {
    const a = owner.get(from.toLowerCase());
    const b = to ? owner.get(to.toLowerCase()) : undefined;
    if (a) add(net, `${a}|${coin}|${hash}`, -amount);
    if (b) add(net, `${b}|${coin}|${hash}`, amount);
    time.set(hash, Date.parse(ts));
  };
  const native = NATIVE_COIN[chain];
  if (native)
    for (const t of txs) if (t.value !== "0" && (t.result ?? "success") === "success") leg(t.hash, t.timestamp, t.from.hash, t.to?.hash, native, units(t.value, 18));
  for (const t of tokens) {
    const tok = EVM_TOKENS[chain]?.[(t.token.address_hash ?? t.token.address ?? "").toLowerCase()];
    if (!tok || !t.total?.value) continue;
    leg(t.transaction_hash, t.timestamp, t.from.hash, t.to?.hash, tok.coin, units(t.total.value, tok.decimals) * (tok.wst ? wstRate : 1));
  }
  return toTransfers(net, (k) => {
    const hash = k.split("|")[2];
    return { chain, tx: hash, time: time.get(hash)! };
  });
}
