# Proof of Treasury

SOL ETFs, ETPs and treasury companies say how much SOL they hold. Proof of Treasury shows how much of it sits at addresses anyone can check on Solana, with every figure linked to its source.

On 4 Dec 2026, **12 of 13 SOL ETFs and ETPs hold what they report** (98% or more found on-chain). The other one is not fully attributed yet, which is not a finding about the fund.

Live site: https://proof-of-treasury.vercel.app

![Home: the SOL fund receipt, 12 of 13 funds verified on Solana](docs/screenshots/home.png)

## What it shows

- **Live.** The SOL fund receipt: each fund's reported SOL next to the SOL at its attributed addresses on Solana, stamped VERIFIED when 98% or more is found. Below it, this week in three sentences built from the data, transfers as they happen (with label, counterparty, share of the fund and value at that hour's CoinGecko price), and 30 days of net flows by day and by fund.
- **ETFs.** Every SOL ETF and ETP: reported, found, coverage and staked share; who controls the keys (withdraw authorities) and which validators the funds stake with. Funds that hold BTC, ETH and other coins are checked on their own chains.
- **Treasuries.** The mNAV Lab: 219 treasury companies holding 21 coins, from CoinGecko. Move any coin and see holdings value, profit or loss, mNAV, how far each coin can fall before a company is below cost or valued under its crypto, and a risk score from 0 to 100. Scenarios are shareable links and export to CSV. Then the 24 SOL treasury companies with average cost and latest filings, and government wallets.
- **Staking.** How concentrated the funds' stake is, validator by validator, with on-chain commission and custody keys.
- **Holder pages.** Reported and found over time, every address and stake account with its evidence, validators and transactions on Solana. For companies, every purchase from its filings on the SOL price chart, with the average purchase price.
- **Proof receipts and Verify live.** Every holder prints a receipt. Verify live has your browser re-read every address from Solana at the current slot and stamps the receipt when the total still matches.

| A fund, verified on Solana | Verify live: re-read from the chain in your browser |
| --- | --- |
| ![21Shares ASOL holder page](docs/screenshots/fund.png) | ![ASOL proof receipt re-checked live](docs/screenshots/receipt.png) |

![Treasuries: the mNAV Lab across 219 companies](docs/screenshots/treasuries.png)

## How it works

```mermaid
flowchart LR
  CG["CoinGecko API<br/>treasuries, purchases, prices"] --> P["pipeline/<br/>daily job"]
  IS["Issuer pages<br/>fund holdings"] --> P
  REG["data/registry/<br/>attributed wallets and evidence"] --> P
  SOL["Solana mainnet<br/>Helius RPC"] --> P
  OC["Bitcoin and EVM chains<br/>Esplora, public RPC"] --> P
  P --> D[("data/<br/>JSON committed daily")]
  D --> S["Next.js site<br/>built from data/"]
  S --> B["Browser"]
  B -->|Verify live| R["/api/rpc<br/>read-only proxy"] --> SOL
  B -->|transfers as they happen| L["/api/live"] --> SOL
  B -->|mNAV Lab prices| PR["/api/prices"] --> CG
```

A GitHub Action (`.github/workflows/refresh.yml`) runs `npm run refresh` every day at 06:00 UTC and commits `data/`, so the git history is the time series. The site reads only that data, plus three small server routes for what has to be live.

## How CoinGecko API is used

- `/companies/public_treasury/{coin}` for each of the 21 treasury coins, and `/public_treasury/{entity_id}`: 219 companies with holdings, cost basis, mNAV and website (where each logo is read from). This drives the mNAV Lab and the SOL treasury companies table.
- `/entities/list`: entity ids for companies and governments.
- `/public_treasury/{entity_id}/transaction_history`: 1,982 purchases and sales with the filing behind each one. They give the purchase charts, the estimated average cost where a company has no cost basis, the company trade in "This week" and the latest filings.
- `/public_treasury/{entity_id}/solana/holding_chart`: the reported holdings over time on each company page.
- `/coins/{coin}/market_chart`, daily: values purchases that CoinGecko lists without a USD value, and replaces values more than 2x off that day's price (marked on the site).
- `/coins/{coin}/market_chart`, hourly over the last 30 days: values each transfer at the price of its own hour.
- `/simple/price`: live prices for the mNAV Lab, from the server through `/api/prices` and cached for 60 seconds, so the key never reaches the browser. Without a key the lab keeps the prices of the last snapshot.
- `/onchain/networks/solana/tokens/multi`: liquid staking token prices, to convert them to SOL.
- `/onchain/wallets/{address}/balances`: a second, independent reading of every attributed EVM address next to our own RPC reading.
- `/public_treasury/{entity_id}` for governments: the figure each government wallet set is compared with.

The client switches between a Pro and a Demo key (`COINGECKO_API_PLAN`) and caches every response, so the pipeline also runs on a free Demo key.

## How Solana is used

Through Helius RPC on mainnet:

- `getMultipleAccounts` classifies every attributed address (wallet, stake account, token account).
- `getProgramAccounts` on the Stake program, filtered by withdraw authority, finds the stake accounts each wallet controls, with their validator and state.
- `getTokenAccountsByOwner` finds liquid staking token balances. A token whose market is too thin to price, such as Forward Industries' fwdSOL, is valued from its SPL stake pool account instead: SOL in the pool over tokens issued.
- `getSignaturesForAddress` and `getTransaction` (jsonParsed) on every attributed address and stake account, read incrementally, give each fund's flows: its own accounts' SOL balance changes per transaction, netted so moves between its own accounts cancel out, plus Stake program `delegate`, `deactivate`, `initialize` and `split`.
- `getSignaturesForAddress` every few seconds on the most recently active fund addresses (`/api/live`) feeds the transfers on the home page as they land.
- `getVoteAccounts` and the validator info published through the Config program give each validator's name, stake and commission. A validator that publishes no name is described from what is known: a fund's dedicated validator when most of its stake comes from one fund, else its vote address.
- Verify live on a receipt reads every attributed address from the browser through `/api/rpc`, a proxy that allows only read methods.

Bitcoin and EVM chains get the same check for holders whose addresses are attributed there: confirmed BTC through the public Esplora API, ETH (with stETH, wstETH and WETH), USDT, USDC, AVAX, BNB, WLD and RAIN through public RPC nodes, and HYPE through the Hyperliquid API.

## Setup

Requires Node 24.

```bash
npm install
npm run dev             # http://localhost:3000
```

That is all: the repository contains the latest data, so the site runs without any key. Verify live then reads from Solana's public RPC, and the mNAV Lab uses the snapshot prices.

To fetch fresh data, add keys first:

```bash
cp .env.example .env    # then fill in the keys
npm run refresh         # CoinGecko, issuer and on-chain data into data/
```

`.env.example` lists the variables: `COINGECKO_API_PLAN` (`pro` or `demo`), `COINGECKO_API_KEY` and `HELIUS_API_KEY`. `npm run typecheck` checks the pipeline and the site.

## Layout

- `pipeline/`: scripts that fetch data and write JSON to `data/`.
- `data/registry/`: attributed wallets with evidence and confidence (`npm run check:registry` validates them).
- `src/`: the Next.js site, generated at build time from `data/`.

Not financial advice. Data provided by CoinGecko.
