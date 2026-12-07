# Proof of Treasury

Funds, companies and governments say how much crypto they hold. Proof of Treasury shows how much of it sits at addresses anyone can check on-chain, with every figure linked to its source, and lets your own browser re-read the chain to check it.

On 5 Dec 2026 it traces **about $6.4B in crypto held by 54 funds, companies and governments at more than 1,900 addresses** on Solana, Bitcoin, Ethereum, Hyperliquid and five more chains. **13 of 16 SOL ETFs and ETPs hold what they report** (98% or more found on-chain). The other three are not fully attributed yet, which is not a finding about the funds.

It is for investors, analysts and journalists who hold or cover these ETFs and treasury stocks and today have to take a press release on trust.

Live site: https://proof-of-treasury.vercel.app. Built from 1 Dec 2026 for the Coingecko Long Tail hackathon, Analytics track.

## What the data says (5 Dec 2026)

- **The SOL ETFs check out.** 13 of 16 SOL ETFs and ETPs hold 98% or more of what they report at the addresses attributed to them.
- **Their stake is concentrated.** Funds and companies stake 21.54M SOL with 29 validators. The top 3 take 65.2% of it, and 44.0% sits with validators that publish no name.
- **Nearly a third of priced treasury companies are worth less than their crypto.** 22 of the 74 companies with an mNAV on Coingecko have an mNAV under 1.
- **The newest figure wins.** Where a company's own release is newer than its Coingecko entry, the site compares with the release: H100 reports 3,506.4 BTC after an acquisition, and 91.6% of it sits at its addresses. Custody chains that roll coins to a fresh address every month, such as CoinShares BITC's, are followed to where the coins are now.

![The headline total counts up and re-prices at Coingecko prices, then Replay plays the latest real moves and flashes each holder on the map](docs/gifs/live-home.gif)

## See it move

**VERIFY LIVE.** Type `verify bsol` in the command line. Your browser re-reads every stake account of the Bitwise Solana Staking ETF on Solana, adds them up and prints a slip, stamped when the total still matches the proof.

![Typing verify bsol: the browser re-reads every stake account and prints a stamped slip](docs/gifs/verify-live.gif)

**WHY.** Type `why msol`. The fund page opens at the case behind its addresses: the first deposit, 13,537.5 SOL, is the $1M seed in the prospectus, and every later deposit is a whole creation basket, each with the transaction and the filing. Every holder with attributed addresses has a case like this, and the site re-tests it against each new disclosed figure.

| WHY: the case behind the addresses | The mNAV Lab: crash crypto by half |
| --- | --- |
| ![Typing why msol: the fund page opens at its case, the first deposit equals the prospectus seed](docs/gifs/why-these-addresses.gif) | ![Crash, bull and now presets moving every treasury company](docs/gifs/stress-test.gif) |

## What it shows

- **Live (F1).** The value proven on-chain, re-priced every minute at Coingecko prices. The proof map: every holder as a tile sized by the value found at its addresses and filled up to the share of its disclosed holdings found there. Transfers on every chain as they happen, filtered by SOL, ETFs, treasuries or governments, with label, counterparty, share of holdings and value at that hour's Coingecko price. A payment that repeats is named, such as Operation Olympia's monthly custodian fee. Replay plays the latest real moves again, oldest first, each with its own time, for when the chain is quiet. Then the proof leaderboard, treasury company risk, the latest filings and government wallets.
- **Command line and keys.** Type a ticker (`asol`) to open a holder, `verify asol` to open its proof and re-read the chain, or `why asol` to see why its addresses are its own. F1 to F4 (or 1 to 4) open the sections, a panel's code such as `val` or `cost` opens that panel, and a letter typed anywhere starts a command. KEYS OFF in the status bar turns the single-key shortcuts off; F1 to F4 and Ctrl+K stay.
- **ETFs (F2).** Every SOL ETF and ETP: reported, found, coverage and staked share; what the funds paid for the SOL they hold, each arrival at its day's price, against the live price; who controls the keys (withdraw authorities) and which validators the funds stake with. Funds that hold BTC, ETH and other coins are checked on their own chains.
- **Treasuries (F3).** The mNAV Lab: every treasury company Coingecko lists, whatever coin it holds. Move any coin and see holdings value, profit or loss, mNAV, how far each coin can fall before a company is below cost or valued under its crypto, and a risk score from 0 to 100. Scenarios are shareable links and export to CSV. Then the SOL treasury companies with average cost and latest filings, and government wallets.
- **Staking (F4).** How concentrated the funds' stake is, validator by validator, with on-chain commission and custody keys, and what each holder's stake earned in the last epoch.
- **Holder pages.** Why these addresses: the analyst's case in one paragraph and the checks behind it, linked to the transactions and filings, then how the attribution held up against every disclosed figure since. Reported and found over time, every address and stake account with its evidence, validators and transactions. For companies, every purchase from its filings on the price chart, with the average purchase price.
- **Proofs and VERIFY LIVE.** Every holder has a proof page. VERIFY LIVE has your browser re-read every attributed address on Solana, Bitcoin, Ethereum, BNB Chain, Avalanche, Arbitrum, Optimism, World Chain or Hyperliquid, then prints a slip with what it found next to what the proof said.

## How it works

```mermaid
flowchart LR
  CG["Coingecko API<br/>treasuries, purchases, prices,<br/>wallet balances"] --> P["pipeline/<br/>twice a day"]
  IS["Issuer pages<br/>fund holdings"] --> P
  REG["data/registry/<br/>attributed wallets and evidence"] --> P
  SOL["Solana RPC<br/>stake accounts, history, check"] --> P
  OC["Bitcoin and EVM chains<br/>Esplora, public RPC"] --> P
  P --> D[("data/<br/>JSON, kept between runs")]
  D --> S["Next.js site<br/>built from data/"]
  S --> B["Browser"]
  B -->|VERIFY LIVE| R["/api/rpc<br/>read-only proxy"] --> SOL
  B -->|VERIFY LIVE, other chains| OC
  B -->|transfers as they happen| L["/api/live"] --> SOL
  B -->|live prices, each minute| PR["/api/prices"] --> CG
```

A GitHub Action (`.github/workflows/refresh.yml`) runs `npm run refresh` twice a day, at 05:17 and 17:17 UTC, then builds the site with the new data and deploys it to Vercel. Nothing is committed: `data/` goes from one run to the next in the Actions cache, and the history files gain a point a day. Each step runs on its own: one that fails or times out keeps its last good data, and `data/status.json` records every step's result. The site reads only that data, plus three small server routes for what has to be live. Every 3 hours `.github/workflows/watch.yml` checks the live site: its data is no more than 30 hours old (`/status.json`), and every page passes the same checks as a pull request.

## How Coingecko API is used

- `/companies/public_treasury/{coin}` for each treasury coin, and `/public_treasury/{entity_id}`: every company's holdings, cost basis, mNAV and website (where each logo is read from). This drives the mNAV Lab and the SOL treasury companies table.
- `/entities/list`: entity ids for companies and governments.
- `/public_treasury/{entity_id}/transaction_history`: every purchase and sale, with the filing behind it. They give the purchase charts, the estimated average cost where a company has no cost basis, the company trade in "This week" and the latest filings.
- `/public_treasury/{entity_id}/solana/holding_chart`: the reported holdings over time on each company page.
- `/coins/{coin}/market_chart`, daily: values purchases that Coingecko lists without a USD value, replaces values more than 2x off that day's price (marked on the site), and prices every SOL arrival at an ETF on its own day for the funds' average entry.
- `/coins/{coin}/market_chart`, hourly over the last 30 days: values each transfer at the price of its own hour.
- `/simple/price`: live prices, from the server through `/api/prices` and `/api/live`, cached for 60 seconds so the key never reaches the browser. They re-price the headline total, the ticker, live transfers and the mNAV Lab every minute while the tab is open. Without a key the site keeps the prices of the last snapshot.
- `/onchain/networks/solana/tokens/multi`: liquid staking token prices, to convert them to SOL.
- `/onchain/wallets/{address}/balances`: the balance of every attributed Solana wallet (native SOL and liquid staking tokens) and EVM address. It is the reading the site counts; RPC reads the same addresses as the check, and counts instead where Coingecko has no reading or the two differ by 0.01 or more of the coin (a millionth of a token). Each address on a holder page names the reading it counts, and `status.json` notes every difference. On a Demo key RPC counts, and the site says so.
- The verify feed gives this back under Coingecko's own entity ids: `/api/verify/{entity_id}` for a company or government returns the figure Coingecko reports, with its date and filing, next to the amount visible on-chain, the coverage, the status and the reading behind each address, so a Coingecko page could show the on-chain check next to its own figure. ETFs are at `/api/verify/etf/{id}`, and `/api/verify` lists every holder. The pipeline also counts what it checks in Coingecko's trades: how many it read, valued at the day's price and replaced, shown under the latest filings.
- `/public_treasury/{entity_id}` for governments: the figure each government wallet set is compared with.

The client switches between a Pro and a Demo key (`COINGECKO_API_PLAN`) and caches every response, so the pipeline also runs on a free Demo key.

Powered by [Coingecko API](https://www.coingecko.com/en/api)

## How Solana is used

Through any Solana RPC on mainnet (`SOLANA_RPC_URL`, else the public endpoint):

- `getMultipleAccounts` classifies every attributed address (wallet, stake account, token account) and checks the wallet balances Coingecko reports.
- `getProgramAccounts` on the Stake program, filtered by withdraw authority, finds the stake accounts each wallet controls, with their validator and state.
- `getTokenAccountsByOwner` checks liquid staking token balances. A token whose market is too thin to price, such as Forward Industries' fwdSOL, is valued from its SPL stake pool account instead: SOL in the pool over tokens issued.
- `getSignaturesForAddress` and `getTransaction` (jsonParsed) on every attributed address and stake account, read incrementally, give each fund's flows: its own accounts' SOL balance changes per transaction, netted so moves between its own accounts cancel out, plus Stake program `delegate`, `deactivate`, `initialize` and `split`.
- `getTransactionsForAddress` (1,000 parsed transactions a call, where the RPC offers it; else the two calls above) over the whole history of every ETF stake account, with the two calls above over its custody wallets and stake authorities (`pipeline/fetch-arrivals.ts`), dates the SOL each fund holds. Each transaction is netted over the fund's addresses, a stake account counting only from its creation for, or handover to, one of the fund's keys, so only the SOL that came in from outside or left remains. Arrivals are matched to outflows oldest first and priced on their day.
- `getSignaturesForAddress` every few seconds on the most recently active fund addresses (`/api/live`) feeds the transfers on the home page as they land.
- `slotSubscribe` over WebSocket keeps the slot in the header live. It reads PublicNode's free endpoint, which accepts browsers, falls back to `getSlot` over HTTP every 2 seconds when the socket is blocked, and stops while the tab is hidden.
- `getVoteAccounts` and the validator info published through the Config program give each validator's name, stake and commission. A validator that publishes no name is described from what is known: a fund's dedicated validator when most of its stake comes from one fund, else its vote address.
- `getClusterNodes` gives the gossip address of each of those validators' nodes, placed in a country with DB-IP's free IP-to-country file ([IP Geolocation by DB-IP](https://db-ip.com), CC BY 4.0), so the staking page shows where the funds' stake runs.
- `getLeaderSchedule` (once an epoch), `getBlockProduction` (every minute) and `getBlocks` (every few seconds, from the browser) drive the block tape on the staking page: the leader windows of the validators the funds stake with around the current slot, and which of their slots got a block and which were skipped.
- `getInflationReward` for every stake account of every holder, epoch by epoch, gives the staking income: the SOL each holder earned, its value at the Coingecko price and the simple rate a year, using each epoch's length from the block times of its first blocks. The last 10 epochs are kept, and the ticker shows what the ETFs earned in the last one.
- VERIFY LIVE reads every attributed address and stake account from the browser through `/api/rpc`, a proxy that allows only read methods.

Bitcoin and EVM chains get the same check for holders whose addresses are attributed there: confirmed BTC through the public Esplora API, ETH (with stETH, wstETH and WETH), USDT, USDC, AVAX, BNB, WLD and RAIN through public RPC nodes, and HYPE through the Hyperliquid API. VERIFY LIVE reads the same public endpoints straight from the browser, so no server of ours sits between you and the chain.

## Setup

Requires Node 24.

```bash
npm install
npm run dev             # http://localhost:3000
```

That is all: the repository contains a snapshot of the data, so the site runs without any key. VERIFY LIVE then reads from Solana's public RPC, and prices stay at the last snapshot.

To fetch fresh data, add keys first:

```bash
cp .env.example .env    # then fill in the keys
npm run refresh         # Coingecko, issuer and on-chain data into data/
```

`.env.example` lists the variables: `COINGECKO_API_PLAN` (`pro` or `demo`), `COINGECKO_API_KEY`, `SOLANA_RPC_URL` (any Solana mainnet RPC; empty uses the public endpoint, which is slower) and an optional `SOLANA_RPC_BACKUP_URL`, which takes over when the first one rate limits or fails. `npm run typecheck` checks the pipeline and the site.

The GIFs above are recorded from a running site with `npm run build && npm start`, then `node scripts/record-gifs.mjs` (needs Chrome or Edge).

## Layout

- `pipeline/`: scripts that fetch data and write JSON to `data/`.
- `data/registry/`: attributed wallets with evidence and confidence (`npm run check:registry` validates them).
- `src/`: the Next.js site, generated at build time from `data/`.
- `scripts/`: site checks, and the recorder for the README GIFs.

Not financial advice. Powered by Coingecko API.
