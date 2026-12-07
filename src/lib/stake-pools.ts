// LSTs valued from their SPL stake pool on Solana (SOL in the pool / tokens issued), not from a market price.
// fwdSOL trades only in a near-empty pool, so its market price is far from what each token is backed by.
// Shared by the daily read (pipeline/lib/lst.ts) and VERIFY LIVE, so both value a token the same way.
export const STAKE_POOLS: Record<string, string> = {
  cPQPBN7WubB3zyQDpzTK2ormx1BMdAym9xkrYUJsctm: "2iZHumJq19hyCYkD3xFoZ6dbiFbJ5nqbwALMdJBYQsJa",
};

/** The company that runs each pool: its liquid staking token is its own. */
export const POOL_COMPANY: Record<string, string> = {
  cPQPBN7WubB3zyQDpzTK2ormx1BMdAym9xkrYUJsctm: "forward-industries",
};

/** SPL stake pool account layout: total_lamports (u64) at byte 258, pool_token_supply (u64) right after it. */
export const POOL_TOTAL_OFFSET = 258;
export const POOL_SUPPLY_OFFSET = 266;
