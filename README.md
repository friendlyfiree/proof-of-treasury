# Proof of Treasury

Public companies and ETFs say how much SOL they hold. Proof of Treasury shows how much of it can be seen on Solana right now, with every number linked to its source.

Live site: https://proof-of-treasury.vercel.app

## Screenshots

| Every fund and company, disclosed vs on-chain | One fund, verified on-chain |
| --- | --- |
| ![Home page with the ETF table](docs/screenshots/home.png) | ![21Shares TSOL entity page](docs/screenshots/entity.png) |
| **A gap, stated plainly** | **Insights: validators and control** |
| ![Grayscale GSOL entity page, partly verified](docs/screenshots/partial.png) | ![Insights page](docs/screenshots/insights.png) |

## What it does

- **Disclosed holdings.** SOL held by 24 public treasury companies (with every purchase and the filing behind it) and by the SOL ETFs and ETPs, read from the issuers.
- **On-chain holdings.** Wallets attributed to each company or fund by an on-chain analyst, with evidence and confidence, read on Solana mainnet: native SOL, stake accounts (including those found through their withdraw authority) and liquid staking tokens.
- **Coverage.** On-chain SOL divided by disclosed SOL. Four funds verify at about 100% today.
- **Time series.** A daily job refreshes everything and commits the data, so the git history is the record.
- **Insights and weekly report.** Validator concentration, staked share and controlling keys across funds, and a weekly report generated from the same data.
- **Treasuries: mNAV Lab and risk score.** Move BTC, ETH, SOL and the other coins and see, for all 219 treasury companies CoinGecko tracks across 20 coins (AVAX, BNB, HYPE, XRP, WLD and more), the value of their holdings, profit or loss, mNAV, and how far each coin can fall before a company is below cost or valued at less than its crypto. Each company gets a risk score from 0 to 100: half how close its holdings are to their cost (0 when the coin is 50% above break-even, 50 at break-even, 100 at 50% below), half how far the stock trades below its crypto (0 at mNAV 1.5 or more, 100 at 0.5 or less). The score moves with the scenario, and a curve shows it across the main coin's price. Each company also shows every reported purchase and sale since its first one, on the coin's price chart, with its running average cost. Scenarios are shareable links and export to CSV.
- **Flows.** Every transaction that moves SOL into or out of an attributed fund, read from Solana: deposits, withdrawals, new delegations and unstakes, with net flows per fund for 24 hours, 7 and 30 days, a time-lapse replay and a link to each transaction. Moves between a fund's own wallet and stake accounts cancel out and are not counted.
- **Latest transfers, live.** On the home page: every transfer of $1,000 or more by an attributed ETF, treasury company or government over the last 30 days, on Solana, Bitcoin, Ethereum and Arbitrum, netted per holder so moves between its own addresses cancel out. The most recently active addresses are checked again every 10 seconds, so new transfers appear as they land (Bitcoin ones while still pending), with in and out totals for the last 7 days and a filter for ETFs, treasuries and governments.
- **Governments.** Seized and held coins of the U.S. Government, Taiwan's Ministry of Justice, France's AGRASC, the Czech Ministry of Justice, Finnish Customs and the Swiss and German authorities behind the Cryptomixer seizure, read on Bitcoin and Ethereum (BTC, ETH, USDT, USDC) next to CoinGecko's figure where it has one.
- **Pro pass.** 1 USDC or 0.015 SOL for 30 days, paid with Solana Pay from a connected wallet or a phone. Pages stay free and every address stays public; Pro adds bulk downloads (every attributed wallet and stake account, every flow, the mNAV table) as CSV or JSON.

## How CoinGecko API is used

- `/companies/public_treasury/solana`, `/entities/list`: the list of SOL treasury companies and their ids.
- `/public_treasury/{entity_id}`: holdings, cost basis, unrealized PnL and mNAV per company, and the company website, which is where each company logo on the site is read from.
- `/public_treasury/{entity_id}/transaction_history`: every purchase with its filing link, which the site shows as a timeline.
- `/public_treasury/{entity_id}/solana/holding_chart`: holding history for the charts.
- `/coins/solana/market_chart` and `/simple/price`: SOL price history, used to value purchases that CoinGecko reports without a USD value and to estimate cost basis.
- `/onchain/networks/solana/tokens/multi`: prices of liquid staking tokens, used to convert them to SOL.
- `/companies/public_treasury/{coin}` for all 20 coins that have treasury companies, and `/public_treasury/{entity_id}`: 219 treasury companies with their holdings, cost and mNAV, for the Treasuries page.
- `/public_treasury/{entity_id}/transaction_history` for every company and coin (about 1,900 purchases and sales) and `/coins/{coin}/market_chart` daily prices: the purchase history chart, and the average cost where a company profile has none. Purchases CoinGecko lists without a USD value are valued at that day's price and marked.
- `/simple/price` from the server every minute (`/api/prices`, cached for 60 seconds): live prices of all 20 treasury coins that drive the mNAV Lab scenarios. The live transfers feed (`/api/live`) values each transfer at the same live prices.
- `/public_treasury/{entity_id}` for governments (`united-states`, `finland`): the government figure each attributed government wallet set is compared with.
- `/onchain/wallets/{address}/balances` for every attributed EVM address: a second, independent reading of ETH (with stETH, wstETH and WETH), USDT, USDC, WLD, BNB, AVAX and RAIN next to our own RPC reading. Today all 22 entity and coin rows match.

The client switches between a Pro and a Demo key (`COINGECKO_API_PLAN`) and caches every response, so the site keeps working on a free Demo key.

## How Solana is used

Through Helius RPC on mainnet:

- `getMultipleAccounts` classifies every attributed address (wallet, stake account, token account).
- `getProgramAccounts` on the Stake program, filtered by withdraw authority, finds the stake accounts each wallet controls, with their validator and status.
- `getTokenAccountsByOwner` finds liquid staking token balances.
- `getSignaturesForAddress` and `getTransaction` (jsonParsed) on every attributed address and stake account, read incrementally from the last seen signature, give the Flows page: SOL balance changes of the fund's own accounts per transaction, plus Stake program `delegate`, `deactivate`, `initialize` and `split` instructions.
- `getSignaturesForAddress` every few seconds on the most recently active fund addresses (`/api/live`), and `getTransaction` once per new signature, feed the live transfers on the home page with the same per-fund netting as the Flows page (`src/lib/sol-events.ts`).
- `getVoteAccounts` and the validator info that validators publish through the Config program give each validator's name, stake and commission, used on the Validators page. A validator that publishes no name stays unnamed; the page shows how much of its stake comes from the tracked funds. Names with a public source can be added in `data/registry/validator-labels.json`.

In the site (built from 3 Dec):

- **Wallet connect.** Any Wallet Standard wallet (Phantom, Solflare, Backpack and others) is detected and can connect.
- **Solana Pay.** The Pro pass is a Solana Pay transfer request (USDC via `spl-token`, or SOL) with a reference key derived from the signed-in wallet: `sha256("proof-of-treasury:pro:v1:" + address)`. The server finds payments with `getSignaturesForAddress(reference)`, reads each with `getTransaction` and counts it if it succeeded and moved at least the price to the recipient. No database: anyone can recompute a reference and audit its payments.
- **Sign In With Solana.** The site issues a nonce, the wallet signs a SIWS message (or a plain signed message for wallets without `signIn`), and the server checks the Ed25519 signature before starting a session in a signed, httpOnly cookie. No password, no email, no transaction.
- **Your stake vs the funds.** For a signed-in wallet the profile reads its stake accounts on mainnet and shows which of its validators also hold stake from tracked ETFs and treasury companies.
- The browser talks to Solana through `/api/rpc`, a small proxy that allows only the methods the wallet flow needs, so the Helius key never reaches the browser.

## Beyond Solana: Bitcoin and EVM chains

The same check runs on other chains for funds and companies whose addresses our analyst has attributed: `data/registry/btc/` for Bitcoin, `data/registry/evm/` for EVM chains (each entity lists the coins to read).

- `npm run fetch:btc` reads confirmed balances through the public Esplora API ([mempool.space](https://mempool.space/docs/api/rest), blockstream.info as fallback).
- `npm run fetch:evm` reads ETH (with stETH, wstETH and WETH), USDT and USDC on Ethereum, AVAX on the C-Chain, BNB on BNB Chain, WLD on Ethereum, Optimism and World Chain and RAIN on Arbitrum through public RPC nodes, and HYPE (spot, staked and on HyperEVM) through the Hyperliquid API. ETH staked on the beacon chain and AVAX staked on the P-Chain are not read yet.
- `npm run fetch:transfers` collects the last 30 days of transfers of every attributed address: Bitcoin through Esplora, Ethereum (native ETH and known tokens only, so airdropped spam is ignored) and Arbitrum through the [Blockscout API](https://docs.blockscout.com/devs/apis), Solana from the Flows data. It writes `data/onchain/transfers.json`, including the most recently active addresses that `/api/live` polls (cached for 15 seconds, so the chains see the same load however many people watch). Avalanche (native AVAX) comes from Routescan's free API. BNB and HYPE transfers are not read yet.

Governments are entities of kind `government` in the same folders. Each total is compared with the disclosed figure: CoinGecko `/public_treasury` holdings for companies and governments, and for ETFs the issuer's own figure. `npm run fetch:etps` reads it daily from the issuer's page or API (21Shares, Hashdex, Bitwise, iShares, Virtune, 3iQ, DigitalX, nxtAssets, DDA; `pipeline/lib/etp-sources.ts`, written to `data/etf/crosschain-issuer.json`), and figures that issuers only show in the browser are copied by hand, with their page and date, into `data/etf/crosschain-manual.json`. Results are in `data/onchain/btc.json` and `data/onchain/evm.json`, with one point per day in the matching `-history.json` files.

## Setup

Requires Node 24.

```bash
npm install
cp .env.example .env    # add your CoinGecko and Helius keys
npm run refresh         # fetch CoinGecko, issuer and on-chain data into data/
npm run dev             # site on http://localhost:3000
```

`.env.example` lists the variables: `COINGECKO_API_PLAN` (`pro` or `demo`), `COINGECKO_API_KEY`, `HELIUS_API_KEY` and `AUTH_SECRET` (signs sign-in sessions, only required in production). The repository already contains the latest data, so `npm run dev` works without keys.

## Layout

- `pipeline/`: scripts that fetch data and write JSON to `data/`.
- `data/registry/`: attributed wallets with evidence (`npm run check:registry` validates them).
- `src/`: the Next.js site, generated at build time from `data/`.

Data by CoinGecko API.
