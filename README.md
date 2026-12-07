# Proof of Treasury

Funds, companies and governments say how much crypto they hold. Proof of Treasury shows how much of it sits at addresses anyone can check on-chain, with every figure linked to its source, and lets your own browser re-read the chain to check it.

On 7 Dec 2026 it traces **about $6.1B in crypto held by 54 funds, companies and governments at 2,887 addresses** on Solana, Bitcoin, Ethereum, Hyperliquid and five more chains. **13 of 16 SOL ETFs and ETPs hold what they report** (98% or more found on-chain). The other three are not fully attributed yet, which is not a finding about the funds.

It is for investors, analysts and journalists who hold or cover these ETFs and treasury stocks and today have to take a press release on trust.

Live site: https://proof-of-treasury.vercel.app. Built from 1 Dec 2026 for the Coingecko Long Tail hackathon, Analytics track.

## What the data says (7 Dec 2026)

- **The SOL ETFs check out.** 13 of 16 SOL ETFs and ETPs hold 98% or more of what they report at the addresses attributed to them.
- **Their stake is concentrated.** Funds and companies stake 21.35M SOL with 29 validators. The top 3 take 65.8% of it, and 44.4% sits with validators that publish no name.
- **Nearly a third of priced treasury companies are worth less than their crypto.** 22 of the 74 companies with an mNAV on Coingecko have an mNAV under 1.
- **The newest figure wins.** Where a company's own release is newer than its Coingecko entry, the site compares with the release: H100 reports 3,506.4 BTC after an acquisition, and 91.6% of it sits at its addresses. Custody chains that roll coins to a fresh address every month, such as CoinShares BITC's, are followed to where the coins are now.

![The headline total counts up and re-prices at Coingecko prices, then Replay plays the latest real moves and flashes each holder on the map](docs/gifs/live-home.gif)

## See it move

**VERIFY LIVE.** Type `verify bsol` in the command line. Your browser re-reads every stake account of the Bitwise Solana Staking ETF on Solana, adds them up and prints a slip, stamped when the total still matches the proof.

![Typing verify bsol: the browser re-reads every stake account and prints a stamped slip](docs/gifs/verify-live.gif)

**WHY.** Type `why msol`. The fund page opens at the case behind its addresses: the first deposit, 13,537.5 SOL, is the $1M seed in the prospectus, and every later deposit is a whole creation basket, each with the transaction and the filing. Every holder with attributed addresses has a case like this, and the site re-tests it against each new disclosed figure.

**SOURCES.** Press X on any page. Every figure gets the Coingecko endpoint or Solana RPC method behind it, linked to its docs, and a legend counts them for the page.

| WHY: the case behind the addresses | SOURCES: the API behind every figure |
| --- | --- |
| ![Typing why msol opens the Morgan Stanley fund page at the case behind its addresses: the first deposit, 13,537.5 SOL, is the $1M seed in the prospectus, and each later deposit is a whole creation basket](docs/gifs/why-these-addresses.gif) | ![Pressing X on the Forward Industries page labels every figure with the Coingecko endpoint or Solana RPC method behind it, and a legend counts 13 Coingecko endpoints and 8 Solana RPC methods on the page](docs/gifs/sources-mode.gif) |

## What it shows

- **Live (F1).** The share of all circulating SOL that companies and ETFs report, and how much of it is visible on-chain. The value proven on-chain, re-priced every minute at Coingecko prices. The proof map: every holder as a tile sized by the value found at its addresses and filled up to the share of its disclosed holdings found there. Transfers on every chain as they happen, filtered by SOL, ETFs, treasuries or governments, with label, counterparty, share of holdings and value at that hour's Coingecko price. A payment that repeats is named, such as Operation Olympia's monthly custodian fee. Replay plays the latest real moves again, oldest first, each with its own time, for when the chain is quiet. Then the proof leaderboard, treasury company risk, the latest filings and government wallets.
- **Command line and keys.** Type a ticker (`asol`) to open a holder, `verify asol` to open its proof and re-read the chain, or `why asol` to see why its addresses are its own. F1 to F4 (or 1 to 4) open the sections, a panel's code such as `val` or `cost` opens that panel, and a letter typed anywhere starts a command. KEYS OFF in the status bar turns the single-key shortcuts off; F1 to F4 and Ctrl+K stay.
- **ETFs (F2).** Every SOL ETF and ETP: reported, found, coverage and staked share; what the funds paid for the SOL they hold, each arrival at its day's price, against the live price; who controls the keys (withdraw authorities) and which validators the funds stake with. Funds that hold BTC, ETH and other coins are checked on their own chains.
- **Treasuries (F3).** The mNAV Lab: every treasury company Coingecko lists, whatever coin it holds. Move any coin and see holdings value, profit or loss, mNAV, how far each coin can fall before a company is below cost or valued under its crypto, and a risk score from 0 to 100. Scenarios are shareable links and export to CSV. Choosing a coin shows its price, 24h and 7d change and 7-day line. Then the SOL treasury companies with average cost and latest filings, and government wallets.
- **Staking (F4).** How concentrated the funds' stake is, validator by validator, with on-chain commission and custody keys, and what each holder's stake earned in the last epoch.
- **Sources mode (X).** Every figure on every page labeled with the Coingecko endpoint, Solana RPC method or other feed behind it, linked to its docs; `?sources=1` opens a page with it on.
- **Holder pages.** Why these addresses: the analyst's case in one paragraph and the checks behind it, linked to the transactions and filings, then how the attribution held up against every disclosed figure since. Reported and found over time, every address and stake account with its evidence, validators and transactions. For companies, every purchase from its filings on the price chart, with the average purchase price. The last 30 days of transfers, each marked with the source that read it (Coingecko or Solana RPC). Where Coingecko lists the stock as a real-world asset, the on-chain price of its tokenized shares and the mNAV at that price; for a company that runs its own liquid staking token, where its wallets rank among the token's top holders; and the headlines that name it.
- **Proofs and VERIFY LIVE.** Every holder has a proof page. VERIFY LIVE has your browser re-read every attributed address on Solana, Bitcoin, Ethereum, BNB Chain, Avalanche, Arbitrum, Optimism, World Chain or Hyperliquid, then prints a slip with what it found next to what the proof said.

## How it works

```mermaid
flowchart LR
  CG["Coingecko API<br/>treasuries, purchases, prices,<br/>wallet balances and transfers,<br/>tokenized shares, news"] --> P["pipeline/<br/>twice a day"]
  IS["Issuer pages<br/>fund holdings"] --> P
  REG["data/registry/<br/>attributed wallets and evidence"] --> P
  SOL["Solana RPC<br/>stake accounts, stake pools,<br/>validators, blocks, the check"] --> P
  OC["Bitcoin and EVM chains<br/>Esplora, public RPC"] --> P
  P --> D[("data/<br/>JSON, kept between runs")]
  D --> S["Next.js site<br/>built from data/"]
  S --> B["Browser"]
  B -->|VERIFY LIVE| R["/api/rpc<br/>read-only proxy"] --> SOL
  B -->|VERIFY LIVE, other chains| OC
  B -->|transfers as they happen| L["/api/live"] --> SOL
  B -->|live prices, each minute| PR["/api/prices"] --> CG
```

A GitHub Action (`.github/workflows/refresh.yml`) runs `npm run refresh` twice a day, at 05:17 and 17:17 UTC, then builds the site with the new data and deploys it to Vercel. Nothing is committed: `data/` goes from one run to the next in the Actions cache, and the history files gain a point a day. Each step runs on its own: one that fails or times out keeps its last good data, and `data/status.json` records every step's result. The site reads only that data, plus three small server routes for what has to be live. `.github/workflows/watch.yml` checks the live site every 2 hours and starts a refresh when a scheduled one was missed; twice a day it also checks that the data is no more than 30 hours old (`/status.json`) and that every page passes the same checks as a pull request.

## How Coingecko API is used

Coingecko first: every figure the Coingecko API can give comes from it. It supplies what each holder reports, the prices, and the first on-chain reading of every attributed wallet on Solana and EVM chains. RPC nodes check those readings, and Solana RPC reads only what Coingecko does not cover: stake accounts, stake pools, validators and blocks. The site uses 14 Coingecko endpoints from five families (Public Treasury, market data, real-world assets, news and on-chain), and every data set from them carries a credit made the way Coingecko's attribution guide asks: the Coingecko API logo, or the GeckoTerminal logo for on-chain data. Press X on any page to see the source behind each number.

Four uses go further than reading a list:

1. **Entry prices.** The chain dates every SOL lot that reached an ETF, and `/coins/solana/market_chart` (daily) prices it on that day. This gives the funds' average entry and today's paper result, next to each company's Coingecko cost basis.
2. **Wallets read by Coingecko, checked on-chain.** `/onchain/wallets/{address}/balances` reads the native coins, LSTs and tokens of every attributed wallet on Solana and EVM chains, and `/onchain/networks/solana/wallets/{address}/transfers` lists their transfers with hashes. Solana RPC checks the same wallets and reads the stake accounts, which these endpoints do not cover. Holder pages show where the two readings agree and which one each figure uses.
3. **The stock beside the treasury.** `/rwas/{id}` gives the logos of 10 treasury stocks and the price of their tokenized shares on-chain. Where those shares trade $10,000 or more a day (5 stocks on 7 Dec 2026), holder pages show that price, and the mNAV at it, next to Coingecko's mNAV as an indicative figure, which keeps moving when the US market is closed. `/onchain/networks/solana/tokens/{address}/top_holders` shows whether a company's own LST sits in the company's attributed wallets.
4. **Giving it back.** `/api/verify/{entity_id}` returns, under Coingecko's own entity ids, the figure Coingecko reports next to the amount visible on-chain, the coverage and the second reading. Coingecko's Public Treasury data covers companies and governments, not ETFs, so the same feed adds the 33 ETFs and ETPs the site checks at `/api/verify/etf/{ticker}`.

| Endpoint | What it gives | Where it shows |
|---|---|---|
| `/companies/public_treasury/{coin}`, `/public_treasury/{entity_id}` | holdings, cost basis, mNAV, share count and website for 219 companies holding 21 coins, and each government's figure | mNAV Lab, SOL companies table, governments |
| `/entities/list` | entity ids for companies and governments | links, verify feed |
| `/public_treasury/{entity_id}/transaction_history` | 1,982 purchases and sales, each with its filing | purchase charts, estimated average cost, "This week", latest filings |
| `/public_treasury/{entity_id}/solana/holding_chart` | reported holdings over time | company pages, under the on-chain line |
| `/coins/{coin}/market_chart`, daily | the price on any day | trades listed without USD, values more than 2x off that day's price (replaced and marked), ETF entry prices |
| `/coins/{coin}/market_chart`, hourly | the price of each hour, last 30 days | each transfer at its own hour |
| `/simple/price` | live prices through `/api/prices` and `/api/live`, cached 60 s, key kept on the server | headline total, ticker, live transfers, mNAV, paper result |
| `/coins/markets` | circulating supply, 24h and 7d change, 7-day line | share of all SOL held by companies and ETFs, the mNAV Lab's coin header |
| `/rwas/{id}` | logos of 10 treasury stocks and FSOL, and the price of their tokenized shares | logos, holder pages |
| `/news` | headlines that name a holder | holder pages, ETF page |
| `/onchain/networks/solana/tokens/multi` | LST prices and logos | LSTs converted to SOL (a company's own LST uses its stake pool instead) |
| `/onchain/wallets/{address}/balances` | native coins, LSTs and tokens of every attributed wallet on Solana and EVM chains | wallet holdings on every holder page, checked by RPC, footer count |
| `/onchain/networks/solana/wallets/{address}/transfers` | each wallet transfer with its transaction hash | 30-day transfer lists on holder pages, footer count |
| `/onchain/networks/solana/tokens/{address}/top_holders` | the top holders of a company's LST | company pages |

The pipeline also counts what it checks in the trade records: how many it read, how many it valued at the day's price and how many it replaced. The counts show under the latest filings.

The client switches between a Pro and a Demo key (`COINGECKO_API_PLAN`) and caches every response, so the pipeline also runs on a free Demo key. On a Demo key, the parts that need a paid plan keep their last stored data and show its date.

Powered by [Coingecko API](https://www.coingecko.com/en/api)

## How Solana is used

Solana RPC reads what Coingecko does not cover: stake accounts, stake pools, validators, the leader schedule, blocks, inflation rewards and the live slot, and it checks every wallet balance Coingecko reports. Any Solana RPC on mainnet works (`SOLANA_RPC_URL`, else the public endpoint):

- `getMultipleAccounts` classifies every attributed address (wallet, stake account, token account) and checks the wallet balances Coingecko reports.
- `getProgramAccounts` on the Stake program, filtered by withdraw authority, finds the stake accounts each wallet controls, with their validator and state.
- `getTokenAccountsByOwner` checks liquid staking token balances. A token whose market is too thin to price, such as Forward Industries' fwdSOL, is valued from its SPL stake pool account instead: SOL in the pool over tokens issued.
- `getSignaturesForAddress` and `getTransaction` (jsonParsed) on every attributed address and stake account, read incrementally, give each fund's flows: its own accounts' SOL balance changes per transaction, netted so moves between its own accounts cancel out, plus Stake program `delegate`, `deactivate`, `initialize` and `split`.
- `getTransactionsForAddress` (1,000 parsed transactions a call, where the RPC offers it; else the two calls above) over the whole history of every ETF stake account, with the two calls above over its custody wallets and stake authorities (`pipeline/fetch-arrivals.ts`), dates the SOL each fund holds. Each transaction is netted over the fund's addresses, a stake account counting only from its creation for, or handover to, one of the fund's keys, so only the SOL that came in from outside or left remains. Arrivals are matched to outflows oldest first and priced on their day.
- `getSignaturesForAddress` every few seconds on the most recently active fund addresses (`/api/live`) feeds the transfers on the home page as they land.
- `slotSubscribe` over WebSocket keeps the slot in the header live. It reads a free public endpoint that accepts browsers, falls back to `getSlot` over HTTP every 2 seconds when the socket is blocked, and stops while the tab is hidden.
- `getVoteAccounts` and the validator info published through the Config program give each validator's name, stake and commission. A validator that publishes no name is described from what is known: a fund's dedicated validator when most of its stake comes from one fund, else its vote address.
- `getClusterNodes` gives the gossip address of each of those validators' nodes, placed in a country with DB-IP's free IP-to-country file ([IP Geolocation by DB-IP](https://db-ip.com), CC BY 4.0), so the staking page shows where the funds' stake runs.
- `getLeaderSchedule` (once an epoch), `getBlockProduction` (every minute) and `getBlocks` (every few seconds, from the browser) drive the block tape on the staking page: the leader windows of the validators the funds stake with around the current slot, and which of their slots got a block and which were skipped.
- `getInflationReward` for every stake account of every holder, epoch by epoch, gives the staking income: the SOL each holder earned, its value at the Coingecko price and the simple rate a year, using each epoch's length from the block times of its first blocks. The last 10 epochs are kept, and the ticker shows what the ETFs earned in the last one.
- VERIFY LIVE reads every attributed address and stake account from the browser through `/api/rpc`, a proxy that allows only read methods.
- Sources mode (X) names the Solana RPC method behind each figure, next to the Coingecko endpoints.

Bitcoin and EVM chains get the same check for holders whose addresses are attributed there: confirmed BTC through the public Esplora API, ETH (with stETH, wstETH and WETH), USDT, USDC, AVAX, BNB, WLD and RAIN through public RPC nodes, and HYPE through the Hyperliquid API. VERIFY LIVE reads the same public endpoints straight from the browser, so no server of ours sits between you and the chain.

## Setup

Node 22.18 or later. No keys are needed: the repository holds a snapshot of the data.

```
npm ci
npm run build
npm start
```

Then open http://localhost:3000. On a laptop the install takes about a minute and the build about two (278 pages). A line under the header gives the date of the snapshot, prices stay at that snapshot, and VERIFY LIVE re-reads the addresses from public Solana, Bitcoin and EVM endpoints in your browser.

To fetch fresh data, copy `.env.example` to `.env` (`copy` on Windows, `cp` on macOS and Linux), fill in the keys, then run the pipeline:

```
copy .env.example .env
npm run refresh
```

`.env.example` lists the variables: `COINGECKO_API_PLAN` (`pro` or `demo`), `COINGECKO_API_KEY`, `SOLANA_RPC_URL` (any Solana mainnet RPC; empty uses the public endpoint, which is slower) and an optional `SOLANA_RPC_BACKUP_URL`, which takes over when the first one rate limits or fails. `npm run typecheck` checks the pipeline and the site.

The images above are recorded from the live site with `BASE=https://proof-of-treasury.vercel.app node scripts/record-gifs.mjs` (needs Chrome or Edge).

## Layout

- `pipeline/`: scripts that fetch data and write JSON to `data/`.
- `data/registry/`: attributed wallets with evidence and confidence (`npm run check:registry` validates them).
- `src/`: the Next.js site, generated at build time from `data/`.
- `scripts/`: site checks, and the recorder for the README GIFs.

Not financial advice. Powered by Coingecko API.
