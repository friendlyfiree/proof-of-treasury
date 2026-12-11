# Proof of Treasury

**SOL ETFs and treasury companies: what they report, checked on Solana.**

ETFs and public companies hold billions in SOL, BTC and ETH, and investors take their word for it. Proof of Treasury puts what each holder reports next to what sits at its addresses on-chain right now, prices it with Coingecko data, and lets your own browser re-check the chain.

**[Live site](https://proof-of-treasury.vercel.app)** · **Demo video (3 min):** to come · **[Verify feed (JSON)](https://proof-of-treasury.vercel.app/api/verify)** · Coingecko Long Tail hackathon, Analytics track · built from 3 Dec 2026

![The home page: the value proven on-chain counts up and re-prices at Coingecko prices, the proof map fills each holder up to the share of its disclosed holdings found at its addresses, then Replay plays the latest real transfers and flashes each holder on the map](docs/gifs/live-home.gif)

## The problem

<!-- figures:problem -->
ETFs and public companies now hold **6.70% of all circulating SOL**: 24 companies report 18.82M SOL (Coingecko) and 16 ETFs and ETPs report 20.99M SOL (issuer pages), as of 11 Dec 2026. The US spot SOL ETFs alone had taken in a net $1.58B by October 2026 ([The Block](https://www.theblock.co/news/markets/2026-10-10-ether-etfs-extend-outflow-streak-to-nine-days-as-solana-funds-snap-record-14-week-inflow-run-418215)).

Every one of those figures is a number on a page, and checking it is hard:

- **Many cannot even be read automatically.** For 8 of the 16 SOL funds the issuer's page blocks automated reads, so the figure has to be copied by hand.
- **Reports are far apart.** For half of the 24 SOL treasury companies, the newest purchase or sale on Coingecko's record is 353 days old or more. Until the next report, that record is all the public has, and regulators have looked into trading around these companies' purchase announcements ([The Block](https://www.theblock.co/post/372480/sec-finra-examine-trading-patterns-dats)).
- **The chain moves first.** A fund's SOL moves on Solana when it creates or redeems shares; the issuer publishes its holdings the next day.
- **The addresses are not published.** Two weeks after the US spot bitcoin ETFs launched, Bitwise became the first of ten issuers to share its wallet address ([CoinDesk](https://www.coindesk.com/markets/2024/01/24/bitwise-becomes-first-spot-bitcoin-etf-provider-to-provide-wallet-address)), and few SOL funds publish theirs. One issuer now reconciles its on-chain holdings with its shares every day ([CoinDesk](https://www.coindesk.com/business/2025/07/15/bitwise-adds-proof-of-reserves-for-bitcoin-ether-etfs)); for most funds nobody does this in public, so investors, analysts and journalists take the number on trust.
<!-- /figures:problem -->

Proof of Treasury does it in one place, free: **the reported figure** (Coingecko, issuer pages), **the coins at the holder's addresses today** (Solana, Bitcoin, Ethereum and more), and **what it means at today's price** (Coingecko).

## Who it is for

- **Investors and traders in SOL ETFs and treasury stocks** (BSOL, FSOL, GSOL; FWDI, DFDV, UPXI): check the coins behind a ticker before buying it, see a fund's flows on Solana the day before the issuer publishes, and see how far SOL can fall before a company is below its cost.
- **Analysts**: the dated entry price of the ETFs' SOL, staking income per fund, validator concentration, and mNAV and the Cushion for every treasury company Coingecko lists, with CSV and JSON exports.
- **Journalists**: a proof page per holder to cite, with every source linked, a share image and a live re-check anyone can run.

## What the data says

<!-- figures:data -->
Read from the data in this repository, the snapshot of 11 Dec 2026, 09:16 UTC: on-chain balances at Solana slot 480,138,217 (11 Dec 2026, 08:39 UTC), at Coingecko prices of 11 Dec 2026, 08:34 UTC. `npm start` shows these same figures. The live site reads everything again twice a day, so its figures move on; the last column opens each one as it is today. Every address comes from our own on-chain research, with its evidence on the holder's page; none was taken from an explorer or a label provider.

| Finding | In this snapshot | Today |
| --- | --- | --- |
| Crypto at the addresses we traced | $5.7B held by 54 funds, companies and governments at 2,922 addresses, on Solana and the other chains they use. | [Home](https://proof-of-treasury.vercel.app/) |
| SOL the ETFs report, found on Solana | 20.28M of the 20.99M SOL that 16 SOL ETFs and ETPs report sits at their addresses; 13 of the 16 funds hold 98% or more. A fund under that is not fully attributed yet, which is not a finding about the fund. | [ETFs](https://proof-of-treasury.vercel.app/etfs) |
| SOL in and out of the ETFs | In the 7 days to 11 Dec 2026, 13 SOL ETFs took in 113,225 SOL and paid out 293,345 SOL on Solana: -180,120 SOL net (-$10.6M at the SOL price of each move). Coingecko's on-chain wallet transfers report 10 of these moves too, all with the same SOL. | [Flow card](https://proof-of-treasury.vercel.app/flows/7d) |
| What the ETFs paid for their SOL | $118.44 per SOL on average, against $57.22 at this snapshot: 17.24M SOL, each lot dated on-chain and priced at that day's Coingecko price. | [Entry prices](https://proof-of-treasury.vercel.app/etfs#cost) |
| Treasury companies valued below their crypto | 21 of the 74 companies with an mNAV on Coingecko (mNAV under 1). | [mNAV Lab](https://proof-of-treasury.vercel.app/treasuries) |
| Where the funds stake | Funds and companies stake 21.05M SOL with 29 validators; the top 3 hold 65.7% of it, and 44.6% sits with validators that publish no name. In epoch 1110 the SOL ETFs' stake earned 2,928 SOL. | [Staking](https://proof-of-treasury.vercel.app/staking) |
<!-- /figures:data -->

## At a glance

| | Where to see it |
| --- | --- |
| **Who it helps** | The problem above. The [flow card](https://proof-of-treasury.vercel.app/flows/7d) shows the SOL that went into and out of the SOL ETFs over 24 hours, 7 or 30 days, read on Solana, with each fund's share price. Every ETF row has a [VERIFY](https://proof-of-treasury.vercel.app/receipt/bitwise-bsol?verify=1) button that re-reads the fund's addresses from your browser. The [Cushion](https://proof-of-treasury.vercel.app/treasuries#cush) shows how far a coin can fall before a company is below cost. |
| **Coingecko in the product** | 14 endpoints from five families drive the product: what holders report, every purchase with its filing, daily, hourly and live prices, mNAV, supply, and the first reading of every attributed wallet and stake account, checked by RPC. The two headline insights, the ETFs' entry price and mNAV under 1, exist only with Coingecko data. [Details](#how-coingecko-api-is-used). |
| **Solana in the product** | Stake accounts found by withdraw authority, the funds' moves netted across their own accounts, a check of every ETF account that runs in the visitor's browser at one click, every stake account's history read to date each lot, staking income per epoch, and the funds' validators' blocks as they are made. [Details](#how-solana-is-used). |
| **Runs from this repo** | After the clone, three commands and no keys run it ([Setup](#setup)). The live site refreshes itself twice a day, keeps the last good data when a source fails, and every pull request is checked on every page at desktop and phone width. |
| **Design** | A keyboard-first terminal: F1 to F4, a command line with tickers and verbs, panel codes, X to label every figure with its source. [Design](#design-and-keys). |
| **What is new** | We have not found on-chain proof of SOL ETF holdings, or the dated cost of the funds' SOL, published anywhere else. Every figure links to its source and can be re-checked live. The flow card has its own link and PNG for each period, every holder has a proof page with a share image, and the JSON verify feed uses Coingecko's own entity ids for companies. |

## See it move

**VERIFY ETFS.** Press VERIFY under "Check it yourself" on the home page, or type `verify etfs` in the command line. Nothing reads until you ask: then your browser re-reads every known account of the SOL ETFs on Solana in a few seconds, lights one cell per account by its state (staked, activating, unstaking, in a stake account but not delegated, or wallet) and stamps each fund whose total still matches the daily read.

![Typing verify etfs: the ETF page opens and the browser re-reads every account on Solana, one cell per account lights up by its stake state, and each fund is stamped re-read when its total matches the daily read](docs/gifs/etf-monitor.gif)

| SOURCES: the API behind every figure | WHY: the case behind a fund's addresses |
| --- | --- |
| ![Pressing X on the Forward Industries page labels every figure with the Coingecko endpoint or Solana RPC method behind it, and a legend counts the endpoints and methods on the page](docs/gifs/sources-mode.gif) | ![Typing why msol: the fund page opens at its case, where the first deposit is the seed in the prospectus and every later deposit a whole creation basket, each with its transaction and filing](docs/gifs/why-these-addresses.gif) |

**WHY.** Type `why msol`. The fund page opens at the case behind its addresses: the first deposit, 13,537.5 SOL, is the $1M seed in the prospectus, and every later deposit is a whole creation basket, each with its transaction and filing. Every holder with attributed addresses has a case, re-tested against each new disclosed figure.

**VERIFY LIVE.** Type `verify bsol`, or press VERIFY on a fund's row. Your browser re-reads every stake account of the Bitwise Solana Staking ETF, adds them up and prints a slip, stamped when the total still matches the proof. [Watch it](docs/gifs/verify-live.gif).

**CUSHION.** Type `cush`. For any treasury company, how far its coin can fall before the company is below cost, or valued under its crypto, next to the share of its coins seen at its addresses. [Watch it](docs/gifs/cushion.gif).

## What it shows

| Section | What you get |
| --- | --- |
| Live (F1) | The value proven on-chain at live prices, the SOL ETF map with each fund's share price, the flow card (SOL in and out of 13 SOL ETFs over 24 hours, 7 or 30 days), transfers on every chain as they land, what the ETFs paid for their SOL, and the funds' validators' blocks |
| ETFs (F2) | The SOL ETF monitor re-read from your browser, what the funds paid for their SOL (all funds or one fund, as entry prices or as the paper result day by day), every SOL ETF and ETP reported against found, the US funds' closing prices, premium to NAV and daily flows, custody keys and validators |
| Treasuries (F3) | The mNAV Lab for every treasury company Coingecko lists (move BTC, ETH, SOL and other coin prices and watch mNAV, profit or loss and risk), the Cushion, and the SOL companies checked at their addresses |
| Staking (F4) | How concentrated the funds' stake is, their validators' blocks live, a replay of real fund transactions, and staking income, control and net flows per fund |
| Holder pages | Why these addresses, reported against found over time, every address with its evidence, transfers and news |
| Proof pages | VERIFY LIVE on Solana, Bitcoin, six EVM chains and Hyperliquid, a slip, a share image and a JSON feed |

The [methodology page](https://proof-of-treasury.vercel.app/methodology) gives the statuses, thresholds and sources.

## How Coingecko API is used

Every figure the Coingecko API can give comes from it. It supplies what each holder reports, every price the site uses, and the first on-chain reading of every attributed address: each wallet on Solana and EVM chains and the SOL of each stake account, which RPC nodes then check. The site uses 14 endpoints from five families (Public Treasury, market data, real-world assets, news and on-chain). It prices every SOL lot an ETF received on the day it arrived, sets the on-chain price of tokenized treasury stocks beside Coingecko's mNAV, and gives back a verify feed under Coingecko's own entity ids. The detail is in [docs/coingecko.md](docs/coingecko.md).

| Endpoint | What it gives | Where it shows |
|---|---|---|
| `/companies/public_treasury/{coin}`, `/public_treasury/{entity_id}` | holdings, cost basis, mNAV, share count and website for every company Coingecko lists, whatever coin it holds, and each government's figure | mNAV Lab, Cushion, SOL companies, governments |
| `/entities/list` | entity ids for companies and governments | links, verify feed |
| `/public_treasury/{entity_id}/transaction_history` | every purchase and sale, each with its filing | purchase charts, average cost, latest filings |
| `/public_treasury/{entity_id}/solana/holding_chart` | reported holdings over time | company pages, under the on-chain line |
| `/coins/{coin}/market_chart`, daily | the price on any day | ETF entry prices, the price line and daily paper result of each fund, trades listed without USD |
| `/coins/{coin}/market_chart`, hourly | the price of each hour, last 30 days | each transfer at its own hour, a US ETF's daily flow in SOL |
| `/simple/price` | live prices through `/api/prices` and `/api/live`, cached 60 s, key kept on the server | headline total, ticker, live transfers, mNAV |
| `/coins/markets` | circulating supply, 24h and 7d change, 7-day line | share of all SOL held, the mNAV Lab's coin header |
| `/rwas/{id}` | logos of 10 treasury stocks and the price of their tokenized shares | logos, holder pages |
| `/news` | headlines that name a holder | holder pages, ETF page |
| `/onchain/networks/solana/tokens/multi` | LST prices and logos | LSTs converted to SOL |
| `/onchain/wallets/{address}/balances` | native coins, LSTs and tokens of every attributed wallet on Solana and EVM chains, and the SOL of every stake account the funds and companies control | holdings on every holder page and every fund total, checked by RPC |
| `/onchain/networks/{network}/wallets/{address}/transfers` | each native SOL and token transfer of an attributed wallet on Solana and Arbitrum, with its transaction hash | transfer lists on holder pages, the flow card's move-by-move check |
| `/onchain/networks/solana/tokens/{address}/top_holders` | the top holders of a company's LST | company pages |

Every data set from these endpoints carries a credit as Coingecko's attribution guide asks, on the page, in share images, CSV exports and JSON feeds. The client switches between a Pro and a free Demo key (`COINGECKO_API_PLAN`).

Other sources, each credited where it shows: issuer pages for the funds' reported holdings, SoSoValue for the US SOL ETFs' daily flows and premium to NAV, Alpha Vantage for the funds' closing share prices, DB-IP for validator countries.

Powered by [Coingecko API](https://www.coingecko.com/en/api?utm_source=proof-of-treasury&utm_medium=referral)

## How Solana is used

The proof is read on Solana. A fund's SOL sits in stake accounts, not in a wallet balance, so the site finds every stake account its keys control, reads its state, and re-reads it from your browser on demand. Any Solana mainnet RPC works. The detail is in [docs/solana.md](docs/solana.md).

| Method | What it gives | Where it shows |
|---|---|---|
| `getProgramAccounts` (Stake program) | the stake accounts each attributed key controls, by withdraw authority, with validator and state | holder pages, ETFs, staking |
| `getMultipleAccounts` | the type and balance of every attributed address | holder pages, the check of Coingecko's readings, the ETF monitor's live read |
| `getTokenAccountsByOwner` | liquid staking token balances, valued from the stake pool when the market is thin | holder pages |
| `getSignaturesForAddress`, `getTransaction` | each fund's flows, netted across its own accounts | the flow card, live transfers, fund flows, holder pages |
| `getTransactionsForAddress` | the whole history of every ETF stake account, to date each SOL lot | ETF entry prices |
| `getInflationReward` | staking income per stake account, epoch by epoch | staking, ticker |
| `getVoteAccounts`, `getClusterNodes` | validator names, stake, commission and country | staking |
| `getLeaderSchedule`, `getBlockProduction`, `getBlocks` | the funds' validators' leader slots, produced or skipped | block tape |
| `slotSubscribe` (WebSocket), `getSlot` | the live slot | header, block tape |

VERIFY LIVE and the ETF monitor make these reads from your browser through `/api/rpc`, a proxy that allows only read methods. Bitcoin and EVM holders get the same check through public Esplora, RPC nodes and the Hyperliquid API.

## Design and keys

- **Keyboard first.** F1 to F4 (or 1 to 4) open the four sections. `/` or Ctrl+K opens the command line: a ticker opens its page, `verify <ticker>` its live proof, `why <ticker>` its case. A panel's code, such as `cost`, `val` or `mkt`, opens that panel and its tab. `?` lists every key.
- **Sources mode.** Press X on any page: every figure is labeled with the Coingecko endpoint or Solana RPC method behind it.
- **Motion only for real events**: a new transfer, a new block, a price tick, a re-read. The site follows the reduced-motion setting.
- **Readable everywhere.** Text is 12 px or larger, statuses, gains and losses never rely on color alone (each has a word or a sign), and the layout works on phones. Every pull request is checked on every page at 1440 and 390 px, with Lighthouse on six pages (performance 90+, accessibility 95+).

## Setup

Node 22.18 or later (`node -v`). No keys are needed: the repository holds a snapshot of the data.

```
git clone https://github.com/friendlyfiree/proof-of-treasury.git
cd proof-of-treasury
npm ci
npm run build
npm start
```

Then open http://localhost:3000. On a laptop the install takes about a minute and the build about two. A line under the header gives the date of the snapshot, prices stay at that snapshot, and VERIFY LIVE re-reads the addresses from public Solana, Bitcoin and EVM endpoints in your browser. If port 3000 is taken, run `npm start -- -p 3001`.

To fetch fresh data, copy `.env.example` to `.env` (Windows: `copy .env.example .env`), fill in the keys, then run the pipeline:

```
cp .env.example .env
npm run refresh
```

`.env.example` lists the variables: `COINGECKO_API_PLAN` (`pro` or `demo`), `COINGECKO_API_KEY`, `SOLANA_RPC_URL` (any Solana mainnet RPC; empty uses the public endpoint, which is slower), an optional `SOLANA_RPC_BACKUP_URL`, and the optional `SOSOVALUE_API_KEY` and `ALPHAVANTAGE_API_KEY` (free key) for the US ETF flows and closing prices; without them the committed figures stay, with their dates. `npm run typecheck` checks the pipeline and the site, and `npm run check:site` checks every page after a build (needs Chrome).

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
  B -->|VERIFY LIVE, ETF monitor| R["/api/rpc<br/>read-only proxy"] --> SOL
  B -->|VERIFY LIVE, other chains| OC
  B -->|transfers as they happen| L["/api/live"] --> SOL
  B -->|live prices, each minute| PR["/api/prices"] --> CG
```

A GitHub Action runs `npm run refresh` twice a day, at 05:17 and 17:17 UTC, then builds the site from the new data and deploys it to Vercel. Each step keeps its last good data when it fails, and `/status.json` records every step's result. A second Action checks the live site every 2 hours and starts a refresh when a scheduled one was missed.

## Built during the hackathon

The whole project was built during the hackathon: the first commit is from 3 Dec 2026, and the repository has more than 500 commits in more than 110 pull requests since. Its main parts: the Coingecko client and treasury data, the wallet registry, on-chain verification on Solana, the site and its twice-daily refresh, the mNAV Lab and risk score, Bitcoin and EVM holders, proof pages with VERIFY LIVE, live transfers, the ETF entry prices, staking income, live blocks, the keyboard, sources mode, the ETF monitor, and the US ETF prices and flows.

## Layout

- `pipeline/`: scripts that fetch data and write JSON to `data/`.
- `data/registry/`: attributed wallets with evidence and confidence (`npm run check:registry` validates them).
- `src/`: the Next.js site, generated at build time from `data/`.
- `scripts/`: site checks and the GIF recorder (`node scripts/record-gifs.mjs`, needs Chrome or Edge).
- `docs/`: the Coingecko and Solana detail, and the GIFs.

## License

The code is under the MIT License ([LICENSE](LICENSE)). The attributed addresses, evidence and cases in `data/registry/` are under CC BY-NC 4.0 ([data/registry/LICENSE.md](data/registry/LICENSE.md)). Data from Coingecko and other sources stays under their own terms.

Not financial advice. Powered by Coingecko API.
