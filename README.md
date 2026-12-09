# Proof of Treasury

**SOL ETFs and treasury companies, checked on-chain.**

Funds, companies and governments say how much crypto they hold. Proof of Treasury checks it at their addresses on-chain, ETFs included, links every figure to its source, and lets your own browser re-read the chain.

**[Live site](https://proof-of-treasury.vercel.app)** · **Demo video (3 min):** to come · **[Verify feed (JSON)](https://proof-of-treasury.vercel.app/api/verify)** · Built from 1 Dec 2026 for the Coingecko Long Tail hackathon, Analytics track.

![The home page: the value proven on-chain counts up and re-prices at Coingecko prices, the proof map fills each holder up to the share of its disclosed holdings found at its addresses, then Replay plays the latest real transfers and flashes each holder on the map](docs/gifs/live-home.gif)

## What the data says (8 Dec 2026)

The site traces about **$5.9B in crypto held by 54 funds, companies and governments at 2,918 addresses** on Solana, Bitcoin, Ethereum, Hyperliquid and five more chains. Every address comes from our own on-chain research, with the evidence on its holder page; we took none from an explorer or a label provider.

- 13 of 16 SOL ETFs and ETPs hold 98% or more of what they report at the addresses attributed to them. The other three are not fully attributed yet, which is not a finding about the funds.
- The SOL the ETFs hold arrived at an average price of $118.96, against $59.80 for SOL at this snapshot: 17.44M SOL with an arrival date, each lot dated on-chain and priced at that day's Coingecko price.
- Funds and companies stake 21.33M SOL with 29 validators. The top 3 hold 66.0% of that stake, and 44.3% sits with validators that publish no name. In epoch 1107 the SOL ETFs' stake earned 2,895 SOL.
- 22 of the 74 treasury companies with an mNAV on Coingecko are valued below their crypto (mNAV under 1).
- Where a company's own release is newer than its Coingecko entry, the site compares with the release: H100 reports 3,506.4 BTC after an acquisition, and 91.6% of it sits at its addresses.

## See it move

**VERIFY ETFS.** Type `verify etfs` in the command line. Your browser re-reads all 1,729 known accounts of the 16 SOL ETFs on Solana in a few seconds, lights one cell per account by its state (staked, activating, unstaking, in a stake account but not delegated, or wallet) and stamps each fund whose total still matches the daily read. The monitor re-reads every 5 minutes while the page is open.

![Typing verify etfs: the ETF page opens and the browser re-reads 1,729 accounts on Solana, one cell per account lights up by its stake state, and each fund is stamped re-read when its total matches the daily read](docs/gifs/etf-monitor.gif)

| SOURCES: the API behind every figure | WHY: the case behind a fund's addresses |
| --- | --- |
| ![Pressing X on the Forward Industries page labels every figure with the Coingecko endpoint or Solana RPC method behind it, and a legend counts the endpoints and methods on the page](docs/gifs/sources-mode.gif) | ![Typing why msol: the fund page opens at its case, where the first deposit is the seed in the prospectus and every later deposit a whole creation basket, each with its transaction and filing](docs/gifs/why-these-addresses.gif) |

**WHY.** Type `why msol`. The fund page opens at the case behind its addresses: the first deposit, 13,537.5 SOL, is the $1M seed in the prospectus, and every later deposit is a whole creation basket, each with the transaction and the filing. Every holder with attributed addresses has a case like this, re-tested against each new disclosed figure.

**VERIFY LIVE.** Type `verify bsol`. Your browser re-reads every stake account of the Bitwise Solana Staking ETF on Solana, adds them up and prints a slip, stamped when the total still matches the proof. [Watch it](docs/gifs/verify-live.gif).

**CUSHION.** Type `cush`. For any treasury company, how far its coin can fall before the company is below cost, or valued under its crypto. Where its addresses are attributed, the share of the coin it reports that sits there is shown next to it. [Watch it](docs/gifs/cushion.gif).

## What it shows

For investors, analysts and journalists who hold or cover these ETFs and treasury stocks, and today take a press release on trust. The [methodology page](https://proof-of-treasury.vercel.app/methodology) has the statuses, thresholds and sources.

| Section | What you get |
| --- | --- |
| Live (F1) | The value proven on-chain at live prices, the proof map, and transfers on every chain as they land |
| ETFs (F2) | The SOL ETF monitor, re-read live from your browser: every SOL ETF and ETP reported, found and staked, what the funds paid for their SOL, who holds the keys, and the US funds on the market: closing share price, premium to NAV and the day's flow (prices by Alpha Vantage, flows by SoSoValue) |
| Treasuries (F3) | SOL companies checked at their addresses first, then the Cushion: how far each coin can fall before a company is below cost or valued under its crypto, in the mNAV Lab for every treasury company Coingecko lists |
| Staking (F4) | How concentrated the funds' stake is, what it earned in the last epoch, their validators' blocks, and a replay of the SOL moving into and out of the funds' wallets |
| Holder pages | Why these addresses, reported against found over time, every address with its evidence, recent transfers |
| Proofs | VERIFY LIVE on Solana, Bitcoin, six EVM chains and Hyperliquid, a slip, and a JSON feed |

Type a ticker, `verify <ticker>`, `verify etfs` or `why <ticker>` in the command line, press X on any page for the source of every figure, and press ? for every key and command. The site runs from the keyboard, works on phones and follows your reduced-motion setting.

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

## How Coingecko API is used

Coingecko first: every figure the Coingecko API can give comes from it. It supplies what each holder reports, the prices, and the first on-chain reading of every attributed wallet on Solana and EVM chains; RPC nodes check those readings. The site uses 14 endpoints from five families (Public Treasury, market data, real-world assets, news and on-chain). It prices every SOL lot an ETF received on the day it arrived, sets the on-chain price of tokenized treasury stocks beside Coingecko's mNAV, and gives back a verify feed under Coingecko's own entity ids. The detail is in [docs/coingecko.md](docs/coingecko.md).

| Endpoint | What it gives | Where it shows |
|---|---|---|
| `/companies/public_treasury/{coin}`, `/public_treasury/{entity_id}` | holdings, cost basis, mNAV, share count and website for 219 companies holding 21 coins, and each government's figure | mNAV Lab, SOL companies table, governments |
| `/entities/list` | entity ids for companies and governments | links, verify feed |
| `/public_treasury/{entity_id}/transaction_history` | 1,991 purchases and sales, each with its filing | purchase charts, estimated average cost, latest filings |
| `/public_treasury/{entity_id}/solana/holding_chart` | reported holdings over time | company pages, under the on-chain line |
| `/coins/{coin}/market_chart`, daily | the price on any day | trades listed without USD, ETF entry prices |
| `/coins/{coin}/market_chart`, hourly | the price of each hour, last 30 days | each transfer at its own hour, a US ETF's daily flow in SOL at the 4 pm New York close |
| `/simple/price` | live prices through `/api/prices` and `/api/live`, cached 60 s, key kept on the server | headline total, ticker, live transfers, mNAV |
| `/coins/markets` | circulating supply, 24h and 7d change, 7-day line | share of all SOL held, the mNAV Lab's coin header |
| `/rwas/{id}` | logos of 10 treasury stocks and the price of their tokenized shares | logos, holder pages |
| `/news` | headlines that name a holder | holder pages, ETF page |
| `/onchain/networks/solana/tokens/multi` | LST prices and logos | LSTs converted to SOL |
| `/onchain/wallets/{address}/balances` | native coins, LSTs and tokens of every attributed wallet on Solana and EVM chains | wallet holdings on every holder page, checked by RPC |
| `/onchain/networks/{network}/wallets/{address}/transfers` | each token transfer of an attributed wallet on Solana and Arbitrum, with its transaction hash | transfer lists on holder pages |
| `/onchain/networks/solana/tokens/{address}/top_holders` | the top holders of a company's LST | company pages |

Every data set from these endpoints carries a credit as Coingecko's attribution guide asks, on the page, in share images, CSV exports and JSON feeds. The client switches between a Pro and a free Demo key (`COINGECKO_API_PLAN`).

Powered by [Coingecko API](https://www.coingecko.com/en/api?utm_source=proof-of-treasury&utm_medium=referral)

## How Solana is used

Solana RPC reads what Coingecko does not cover and checks every wallet balance Coingecko reports. Any Solana mainnet RPC works. The detail is in [docs/solana.md](docs/solana.md).

| Method | What it gives | Where it shows |
|---|---|---|
| `getMultipleAccounts` | the type and balance of every attributed address | holder pages, the check of Coingecko's readings, the ETF monitor's live read |
| `getProgramAccounts` (Stake program) | the stake accounts each wallet controls, by withdraw authority, with validator and state | holder pages, ETFs, staking |
| `getTokenAccountsByOwner` | liquid staking token balances, valued from the stake pool when the market is thin | holder pages |
| `getSignaturesForAddress`, `getTransaction` | each fund's flows, netted across its own accounts | transfers, holder pages |
| `getTransactionsForAddress` | the whole history of every ETF stake account, to date each SOL lot | ETF entry prices |
| `getVoteAccounts`, `getClusterNodes` | validator names, stake, commission and country | staking |
| `getLeaderSchedule`, `getBlockProduction`, `getBlocks` | the funds' validators' leader slots, produced or skipped | block tape on the staking page |
| `getInflationReward` | staking income per stake account, epoch by epoch | staking, ticker |
| `slotSubscribe` (WebSocket), `getSlot` | the live slot | header |

VERIFY LIVE and the ETF monitor make these reads from your browser through `/api/rpc`, a proxy that allows only read methods. Bitcoin and EVM holders get the same check through public Esplora, RPC nodes and the Hyperliquid API.

## Setup

Node 22.18 or later. No keys are needed: the repository holds a snapshot of the data.

```
npm ci
npm run build
npm start
```

Then open http://localhost:3000. On a laptop the install takes about a minute and the build about two (279 pages). A line under the header gives the date of the snapshot, prices stay at that snapshot, and VERIFY LIVE re-reads the addresses from public Solana, Bitcoin and EVM endpoints in your browser.

To fetch fresh data, copy `.env.example` to `.env` (Windows: `copy`), fill in the keys, then run the pipeline:

```
cp .env.example .env
npm run refresh
```

`.env.example` lists the variables: `COINGECKO_API_PLAN` (`pro` or `demo`), `COINGECKO_API_KEY`, `SOLANA_RPC_URL` (any Solana mainnet RPC; empty uses the public endpoint, which is slower) an optional `SOLANA_RPC_BACKUP_URL`, and the optional `SOSOVALUE_API_KEY` and `ALPHAVANTAGE_API_KEY` (free key) for the US ETF flows and closing prices; without them the committed figures stay, with their dates. `npm run typecheck` checks the pipeline and the site. The GIFs are recorded with `node scripts/record-gifs.mjs` (needs Chrome or Edge).

## Layout

- `pipeline/`: scripts that fetch data and write JSON to `data/`.
- `data/registry/`: attributed wallets with evidence and confidence (`npm run check:registry` validates them).
- `src/`: the Next.js site, generated at build time from `data/`.
- `scripts/`: site checks and the GIF recorder.
- `docs/`: the Coingecko and Solana detail, and the GIFs.

## License

The code is under the MIT License ([LICENSE](LICENSE)). The attributed addresses, evidence and cases in `data/registry/` are under CC BY-NC 4.0 ([data/registry/LICENSE.md](data/registry/LICENSE.md)). Data from Coingecko and other sources stays under their own terms.

Not financial advice. Powered by Coingecko API.
