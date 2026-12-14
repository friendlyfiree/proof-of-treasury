# How Coingecko API is used

Coingecko first: every figure the Coingecko API can give comes from it. It supplies what each company and government reports (the ETF figures come from the issuers' own pages), the prices, and the first on-chain reading of the attributed Solana wallets and stake accounts and of the EVM wallets it covers. RPC nodes check those readings, and Solana RPC reads what Coingecko does not cover: which stake accounts a key controls, their state and history, stake pools, validators and blocks ([docs/solana.md](solana.md)). The endpoint table is in the [README](../README.md#how-coingecko-api-is-used).

## Four uses that go further than reading a list

1. **Entry prices.** The chain dates every SOL lot that reached an ETF, and `/coins/solana/market_chart` (daily) prices it on that day. This gives the funds' average entry and today's paper result, next to each company's Coingecko cost basis.
2. **Balances read by Coingecko, checked on-chain.** `/onchain/wallets/{address}/balances` reads the native coins, LSTs and tokens of every attributed wallet on Solana and EVM chains, and the SOL of every stake account. `/onchain/networks/{network}/wallets/{address}/transfers` lists the wallets' native SOL and token transfers on Solana and Arbitrum, with hashes; for a stake account it shows only plain SOL transfers, such as 1 lamport sent to many addresses at once, and not its creation, deposits or withdrawals, so those moves come from Solana RPC. RPC reads every balance a second time. Holder pages show where the two readings agree and which one each figure uses.
3. **The stock beside the treasury.** `/rwas/{id}` gives the logos of 10 treasury stocks and the price of their tokenized shares on-chain. Where those shares trade $10,000 or more a day, holder pages show that price, and the mNAV at it, next to Coingecko's mNAV as an indicative figure, which keeps moving when the US market is closed. `/onchain/networks/solana/tokens/{address}/top_holders` shows whether a company's own LST sits in the company's attributed wallets.
4. **Giving it back.** `/api/verify/{entity_id}` returns, under Coingecko's own entity ids, the figure Coingecko reports next to the amount visible on-chain, the coverage and the second reading. Coingecko's Public Treasury data covers companies and governments, not ETFs, so the same feed adds the ETFs and ETPs the site checks at `/api/verify/etf/{ticker}`.

## Checks on the trade records

`/public_treasury/{entity_id}/transaction_history` often lists a trade without its USD value. The pipeline values those at the day's price from `/coins/{coin}/market_chart`, and replaces a value more than 2x off that day's price, marking it. It counts what it checks: how many trades it read, how many it valued at the day's price and how many it replaced. The counts show under the latest filings.

## Live prices

`/simple/price` reaches the browser only through `/api/prices` and `/api/live`, cached for 60 seconds, so the key stays on the server and the route can call no other endpoint. A copy of the site without a key serves the stored prices of its snapshot and says when they are from.

## Pro and Demo keys

The client switches between a Pro and a Demo key (`COINGECKO_API_PLAN`) and caches every response, so the pipeline also runs on a free Demo key. On a Demo key, the parts that need a paid plan keep their last stored data and show its date.

## Credit

Every data set from the Coingecko API carries a credit made the way Coingecko's attribution guide asks: the Coingecko API logo, or the GeckoTerminal logo for on-chain data. Share images, the downloadable card, CSV exports and the JSON feeds carry it too. Press X on any page to see the endpoint behind each number.

Powered by [Coingecko API](https://www.coingecko.com/en/api?utm_source=proof-of-treasury&utm_medium=referral)
