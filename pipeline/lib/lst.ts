import { cg } from "./coingecko.ts";
import { rpc } from "./solana.ts";

// Liquid staking tokens we count as SOL. Mints checked against CoinGecko symbols on 3 Dec 2026.
export const LST_MINTS: Record<string, string> = {
  J1toso1uCk3RLmjorhTtrVwY9HJ7X8V9yYac6Y7kGCPn: "JitoSOL",
  mSoLzYCxHdYgdzU16g5QSh3i5K3z3KZK7ytfqcJm7So: "mSOL",
  bSo13r4TkiE4KumL71LsHTPpL2euBYLFx6h9HP3piy1: "bSOL",
  "5oVNBeEEQvYi1cX3ir8Dx5n1P7pdxydbGF2X4TxVusJm": "INF",
  jupSoLaHXQiZZTSfEWMTRRgpnyFm8f6sZdosWBjx93v: "JupSOL",
  "7dHbWXmci3dT8UFYWYZweBLXgycu7Y3iL6trKn1Y7ARj": "stSOL",
  he1iusmfkpAdwvxLNGV8Y1iSbj4rUy6yMhEA3fotn9A: "hSOL",
  Dso1bDeDjCQxTrWHqUUi63oBvV7Mdm6WaobLbQ7gnPQ: "dSOL",
  "7Q2afV64in6N6SeZsAAB81TJzwDoD6zpqmHkzi9Dcavn": "JSOL",
};

const TOKEN_PROGRAM = "TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA";

export type LstHolding = { token_account: string; owner: string; mint: string; symbol: string; amount: number };

type TokenInfo = { mint: string; owner: string; tokenAmount: { uiAmount: number | null } };

export function lstFromParsed(address: string, info: TokenInfo): LstHolding | null {
  const symbol = LST_MINTS[info.mint];
  const amount = info.tokenAmount.uiAmount ?? 0;
  return symbol && amount > 0 ? { token_account: address, owner: info.owner, mint: info.mint, symbol, amount } : null;
}

/** LST balances held by a wallet (classic SPL token accounts). */
export async function lstByOwner(owner: string): Promise<LstHolding[]> {
  type Res = { value: { pubkey: string; account: { data: { parsed: { info: TokenInfo } } } }[] };
  const r = await rpc<Res>("getTokenAccountsByOwner", [owner, { programId: TOKEN_PROGRAM }, { encoding: "jsonParsed", commitment: "finalized" }]);
  return r.value.map((v) => lstFromParsed(v.pubkey, v.account.data.parsed.info)).filter((h): h is LstHolding => h !== null);
}

/**
 * SOL value of one unit of each LST, as the ratio of CoinGecko USD prices (LST / SOL).
 * A mint with no CoinGecko price is left out and reported as unvalued.
 */
export async function lstSolRates(mints: string[]): Promise<{ rates: Map<string, number>; source: string; fetched_at: string }> {
  const rates = new Map<string, number>();
  if (!mints.length) return { rates, source: "", fetched_at: new Date().toISOString() };
  const solPrice = await cg<{ solana: { usd: number } }>("/simple/price", { ids: "solana", vs_currencies: "usd" }, 10 * 60 * 1000);
  type Multi = { data: { attributes: { address: string; price_usd: string | null } }[] };
  const path = `/onchain/networks/solana/tokens/multi/${mints.join(",")}`;
  const tokens = await cg<Multi>(path, {}, 10 * 60 * 1000);
  for (const t of tokens.body.data) {
    const usd = Number(t.attributes.price_usd);
    if (usd > 0) rates.set(t.attributes.address, usd / solPrice.body.solana.usd);
  }
  return { rates, source: `${path} and /simple/price?ids=solana`, fetched_at: tokens.fetched_at };
}
