# How Solana is used

Solana RPC finds the stake accounts each key controls and reads what Coingecko does not cover: their state and history, stake pools, validators, the leader schedule, blocks, inflation rewards and the live slot. It also checks every balance Coingecko reports. Any Solana mainnet RPC works (`SOLANA_RPC_URL`, else the public endpoint).

## Holdings

- `getMultipleAccounts` classifies every attributed address (wallet, stake account, token account) and checks the wallet balances Coingecko reports.
- `getProgramAccounts` on the Stake program, filtered by withdraw authority, finds the stake accounts each wallet controls, with their validator and state.
- `getTokenAccountsByOwner` checks liquid staking token balances. A token whose market is too thin to price, such as Forward Industries' fwdSOL, is valued from its SPL stake pool account instead: SOL in the pool over tokens issued.

- When a fund's last report is older than the site's daily snapshots, its balance on the report's date is worked back from the chain: today's total with every later move into or out of its addresses undone (`onchainThen` in `src/lib/data.ts`). Fidelity's FSOL is checked this way: its last SOL count is in a quarterly filing.

## Flows and entry prices

- `getSignaturesForAddress` and `getTransaction` (jsonParsed) on every attributed address and stake account, read incrementally, give each fund's flows: its own accounts' SOL balance changes per transaction, netted so moves between its own accounts cancel out, plus Stake program `delegate`, `deactivate`, `initialize` and `split`.
- `getTransactionsForAddress` (1,000 parsed transactions a call, where the RPC offers it; else the two calls above) over the whole history of every ETF stake account, with the two calls above over its custody wallets and stake authorities (`pipeline/fetch-arrivals.ts`), dates the SOL each fund holds. Each transaction is netted over the fund's addresses, a stake account counting only from its creation for, or handover to, one of the fund's keys, so only the SOL that came in from outside or left remains. Arrivals are matched to outflows oldest first and priced on their day with Coingecko's daily price.
- `getSignaturesForAddress` every few seconds on the most recently active fund addresses (`/api/live`) feeds the transfers on the home page as they land.

## Validators and blocks

- `getVoteAccounts` and the validator info published through the Config program give each validator's name, stake and commission. A validator that publishes no name is described from what is known: a fund's dedicated validator when most of its stake comes from one fund, else its vote address.
- `getClusterNodes` gives the gossip address of each of those validators' nodes, placed in a country with DB-IP's free IP-to-country file ([IP Geolocation by DB-IP](https://db-ip.com), CC BY 4.0), so the staking page shows where the funds' stake runs.
- `getLeaderSchedule` (once an epoch), `getBlockProduction` (every minute) and `getBlocks` (every few seconds, from the browser) drive the block tape on the home and staking pages: the leader windows of the validators the funds stake with around the current slot, and which of their slots got a block and which were skipped.
- `getInflationReward` for every stake account of every holder, epoch by epoch, gives the staking income: the SOL each holder earned, its value at the Coingecko price and the simple rate a year, using each epoch's length from the block times of its first blocks. The last 10 epochs are kept, and the ticker shows what the ETFs earned in the last one.
- `slotSubscribe` over WebSocket keeps the slot in the header live. It reads a free public endpoint that accepts browsers, falls back to `getSlot` over HTTP every 2 seconds when the socket is blocked, and stops while the tab is hidden.

## In the browser

- VERIFY LIVE reads every attributed address and stake account from the browser through `/api/rpc`, a proxy that allows only read methods.
- Sources mode (X) names the Solana RPC method behind each figure, next to the Coingecko endpoints.

## Other chains

Bitcoin and EVM chains get the same check for holders whose addresses are attributed there: confirmed BTC through the public Esplora API, ETH (with stETH, wstETH and WETH), USDT, USDC, AVAX, BNB, WLD and RAIN through public RPC nodes, AVAX staked on Avalanche's P-Chain through Avalanche's own API, and HYPE through the Hyperliquid API. On these chains VERIFY LIVE calls the public endpoints straight from the browser. On Solana it goes through the proxy above, because public Solana nodes refuse account reads that come from a browser.
