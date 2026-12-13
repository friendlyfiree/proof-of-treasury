# Proof of Treasury

**SOL ETFs and treasury companies say how much crypto they hold. This site finds the coins on-chain, puts the two numbers side by side, and lets your own browser redo the count.** The addresses of the 16 SOL ETFs are our own attribution, each published with the evidence behind it and the date it entered git. Coingecko's API gives the first balance reading of the Solana wallets and stake accounts, and the price of SOL on the day each lot reached a fund.

[Live site](https://proof-of-treasury.vercel.app) · [Demo video, 2:51](https://youtu.be/6RI_Yqixpok) · [On X](https://x.com/aksusarya_eth/status/2131997615667728625) · [Methodology](https://proof-of-treasury.vercel.app/methodology) · [JSON feed](https://proof-of-treasury.vercel.app/api/verify)

Built for Coingecko's Long Tail hackathon, Analytics track, starting 3 December 2026.

![Proof of Treasury home page](docs/gifs/live-home.gif)

*GIF 1, the home page. Every tile is a SOL ETF, filled up to the share of its reported SOL that we find at its addresses. Press Replay and the latest real transfers come in one by one, each lighting up its fund.*

## Try it in a minute

- **[Count the coins yourself](https://proof-of-treasury.vercel.app/etfs?verify=1#mon).** Your browser re-reads every account of the 16 SOL ETFs on Solana and adds them up, in about three seconds.
- **[See where the SOL went](https://proof-of-treasury.vercel.app/flows/7d).** What went into and out of the ETFs in a week, on one card that is ready to post.
- **[Ask why an address is Fidelity's](https://proof-of-treasury.vercel.app/entity/fidelity-fsol#why).** The fund reported $9.27M going out for 8 December. Two days later 154,439 SOL left its wallet: $60.02 a SOL, against a close of $59.89 on the 8th. [Bitwise and Morgan Stanley match the same way](#are-the-addresses-right), at addresses published days before the transfers.
- **[Move the price of SOL](https://proof-of-treasury.vercel.app/treasuries).** Treasury companies are here too. See which ones trade below the crypto they hold, and how that changes with the price.

## Who it is for

People who follow the money in these funds and companies and do not read block explorers.

- **Fund investors** see whether the SOL a fund reports is at its addresses, and what SOL was worth on the day it arrived.
- **Traders** see SOL going into and out of the ETFs over a day, a week or a month, with the six funds that the usual US tables leave out.
- **Journalists** get figures they can quote. Press X and each one names its source, and every transfer links to its transaction.
- **Analysts** get the addresses with the evidence for each, and a JSON feed to check their own numbers against.

## The problem

<!-- figures:problem -->
Sixteen SOL ETFs and ETPs say they hold 21.02M SOL, and 24 public companies say they hold another 18.82M. Together that is **6.70% of all circulating SOL** (13 Dec 2026), and by October the US funds alone had taken in a net $1.58B ([The Block](https://www.theblock.co/news/markets/2026-10-10-ether-etfs-extend-outflow-streak-to-nine-days-as-solana-funds-snap-record-14-week-inflow-run-418215)). Each of those figures is a number on a web page or in a filing. Try to check one and this is what you run into:

- Few say where the coins are. Strategy, the largest treasury company, calls publishing its addresses "a bad idea" ([The Block](https://www.theblock.co/post/355811/strategy-saylor-onchain-proof-of-reserves-bad-idea-security-threats-lack-of-liabilities)). Bitwise was the first of the ten US bitcoin ETF issuers to share one ([CoinDesk](https://www.coindesk.com/markets/2024/01/24/bitwise-becomes-first-spot-bitcoin-etf-provider-to-provide-wallet-address)), then took its public list of nearly 90 down and has an accounting firm confirm the balance instead ([CoinDesk](https://www.coindesk.com/business/2025/07/15/bitwise-adds-proof-of-reserves-for-bitcoin-ether-etfs)). The addresses of all 16 SOL funds here had to be traced.
- The figures are old. For half of the 24 companies, the newest purchase or sale on Coingecko's record is at least 355 days old. Fidelity's fund page gives no SOL count at all; the last one is in a filing for 30 Sep 2026, and 265,373 SOL net has left its addresses since. The SEC and FINRA have asked some of these companies about unusual trading ahead of their purchase announcements ([The Block](https://www.theblock.co/post/372480/sec-finra-examine-trading-patterns-dats)).
- Eight of the 16 fund pages turn scripts away, so their figure has to be copied by hand.
- The day's flows usually arrive as somebody's post on X, in dollars and for the US funds only. [Farside's table](https://farside.co.uk/sol/), a common source, has seven. None of it shows the transaction.
<!-- /figures:problem -->

## What you can do here

Underneath is a list we built by hand: the addresses of every holder we could trace, each with the evidence for it. Twice a day the site adds up what they hold, prices it with Coingecko and sets the total next to the reported figure. It is free, with no account and no wallet to connect.

### Read the day's ETF flows in one click

<!-- figures:flows -->
If you are new to on-chain data, or just busy, start here. One button on the home page opens the SOL that went into and out of 14 ETFs over 24 hours, 7 days or 30 days, read from their addresses. Eight of them trade in the US. The other six are listed in Canada, Germany, Sweden and Switzerland, so the usual US tables leave them out. Open a fund to see its largest transactions. The card has its own link and a PNG, so the next post can be yours.
<!-- /figures:flows -->

![The flow card](docs/gifs/flow-card.gif)

*GIF 2, the flow card: 7 days, 24 hours, 30 days, then Fidelity's row open on its largest transactions. Coingecko's SOL price runs above the bars.*

### Count the coins yourself

<!-- figures:verify -->
Type `verify etfs`, or press the button on the home page. Your browser re-reads all 1,725 accounts of the 16 SOL ETFs in a few seconds, adds them up and stamps each fund whose total still matches our daily read. Every other holder has the same button on its own page, on Bitcoin, six EVM chains and Hyperliquid too.
<!-- /figures:verify -->

![verify etfs](docs/gifs/etf-monitor.gif)

*GIF 3, `verify etfs`: each fund's bar fills as your browser reads its accounts, colored by stake state, and a stamp closes the count.*

### Ask why an address belongs to a fund

Type `why msol`. Morgan Stanley's first deposit was 13,537.5 SOL on 28 July 2026 ([transaction](https://solscan.io/tx/5AQ9zZ8E2kZPrqv9RuDQ4HQxu4oMUT3PmmZfXB3zZm6xLwt2fUUZtCpRjANhk17GAeyjykGcZBPnV6NsECBBkys2)). That is the $1M seed in its [prospectus](https://www.sec.gov/Archives/edgar/data/2103547/000110465926086351/tm2534148-9_424b3.htm): 50,000 shares at $20. Share creations since then have arrived in whole baskets of 10,000 shares. Every holder we traced has a case like this on its page, with its transactions and filings.

![why msol](docs/gifs/why-these-addresses.gif)

*GIF 4, `why msol`: the fund page opens at its case, four checks with their transactions and documents. In between, X labels every figure on the page with the Coingecko endpoint or Solana RPC method behind it.*

### See how much room a treasury company has

The [mNAV Lab](https://proof-of-treasury.vercel.app/treasuries) holds every treasury company Coingecko tracks. Move the price of SOL, BTC or ETH, and each company's mNAV and profit move with it. The [Cushion](https://proof-of-treasury.vercel.app/treasuries#cush) gives one figure per company: how far its coin can fall before the holdings are worth less than they cost.

## Are the addresses right?

It is the first thing to ask about a list like this, so here is a test with numbers that are not ours. US funds reported these flows for 8 December, in dollars. The SOL moved one and two business days later, at addresses we had committed days before: Morgan Stanley's on [3 December](https://github.com/friendlyfiree/proof-of-treasury/commit/77f7bbb), Bitwise's on [4 December](https://github.com/friendlyfiree/proof-of-treasury/commit/fe1a653), Fidelity's on [5 December](https://github.com/friendlyfiree/proof-of-treasury/commit/20e41c3). Fidelity's [annual report](https://www.sec.gov/Archives/edgar/data/2063380/000119312526123930/fsol-20251231.htm) describes next-business-day delivery for in-kind creations and delivery by the second business day for redemptions, with other times the sponsor can set; the transfers here match the reported flows in direction and approximate value, not in exact timing.

| Fund | Reported for 8 Dec | Moved on Solana | USD per SOL |
| --- | --- | --- | --- |
| Fidelity FSOL | -$9,269,415 | [154,439 SOL out](https://solscan.io/tx/24DaHxZEMoKiCWH5DBkLwSpBDoEVio6EdaTm4XM4V3LXn2jAR17JwBpmbZmmHFivvFQUjvUDi3vtSYopDwAAwKZY), 10 Dec 17:58 UTC | 60.02 |
| Bitwise BSOL | -$2,501,704 | [41,685 SOL out](https://solscan.io/tx/2ssxjPCuvRHZk4CPTpdm4KoA5RU4fEjELiMi47ohWxSfMwJN8KsxNpRqT4Wf57QzCqW2NmcwWeRaJoR67AxeirSd), 9 Dec 20:24 UTC | 60.01 |
| Morgan Stanley MSOL | +$162,611 | [2,711 SOL in](https://solscan.io/tx/3QCg15Ep7ybjpKGi2d5ZqH283JFC1D4TFzgNsQzRU4bL9sCRGQpRH2wSVt6gYmb9iwPGvDgBP18KqjkkW9nH6toE), 9 Dec 16:44 UTC | 59.99 |

Divide the dollars by the SOL, and three issuers land on the same price to within three cents. Coingecko had SOL at $59.89 at that day's New York close. Grayscale's smaller outflow (-$0.4M) fits only in part: 3,947 SOL left on 10 December. Canary's SOLC (-$0.2M), the fifth US fund with a flow that day, is not among the funds traced here. The test also runs the other way: Fidelity reported +$3,507,845 for 10 December, and [59,414 SOL came in](https://solscan.io/tx/2wJWYfGfjuCJpiwdykqLCvs8BfzKJ5WEiNhBuQBjFLYCMLBDuY298y3LgHGnjndEbuqWggowvrVC4J6ceGBGmwAN) on 11 December at 22:59 UTC: $59.04 a SOL, against a close of $58.86 on the 10th. The reported flows are in `data/market/history`, and [Farside](https://farside.co.uk/sol/) shows the same day in millions.

A second test uses a company. We committed a Forward Industries wallet on [4 December](https://github.com/friendlyfiree/proof-of-treasury/commit/fe1a653). On 7 December [636,000 SOL left it](https://solscan.io/tx/92dSRzj6TeDMvirLKzk3bNrdSXEHc3k44WyMrAAYDyfBPh6KbFvM8UsLrNssjAMbgBzYdk2HDcSTYx6iLQKFJMh) in one transaction at 16:26 UTC, and the [8 December snapshot](https://github.com/friendlyfiree/proof-of-treasury/blob/548e678/data/coingecko/transfers.json) recorded it from both Coingecko and a Solana node. Forward's [8-K](https://www.sec.gov/Archives/edgar/data/38264/000168316826009393/forward_8k.htm), signed on 9 December, reports a loan of about $31.6 million drawn from FalconX on 7 December and secured by 636,000 SOL. The filing does not name the receiving wallet.

## What the data says

<!-- figures:data -->
The data in this repository, as of 13 Dec 2026, 06:33 UTC: balances at Solana slot 480,898,815, Coingecko prices of 05:54 UTC. `npm start` shows these figures. The live site reads everything again twice a day, so the links show newer ones.

| Finding | Behind it | Live |
| --- | --- | --- |
| **$6.4B** traced to 2,939 addresses | Held by 55 funds, companies and governments on nine chains. | [Home](https://proof-of-treasury.vercel.app/) |
| **20.39M SOL** at the ETFs' addresses, against the 21.02M they report | 13 of the 16 funds hold 98% or more of their figure. FSOL reads 88% because its figure is from 30 Sep 2026: its addresses held 100.9% of it on 1 Oct 2026. NCIQ (33%) and SSK (34%) are not fully traced yet. | [ETFs](https://proof-of-treasury.vercel.app/etfs) |
| **-204,833 SOL** net in 7 days | 14 ETFs took in 213,265 SOL and paid out 418,098 (-$12.3M). The largest: BSOL -194,087 and FSOL -94,597. | [Flow card](https://proof-of-treasury.vercel.app/flows/7d) |
| The ETFs' SOL arrived at **2.0 times** today's price | An estimated $117.91 a SOL on average, against $58.12: -$1B on paper. Covers 17.19M SOL, each lot dated on-chain and priced at Coingecko's SOL price on the day it arrived, which can differ from what was actually paid. | [Entry prices](https://proof-of-treasury.vercel.app/etfs#cost) |
| **21 of 73** treasury companies trade below their crypto | Their mNAV on Coingecko is under 1. | [mNAV Lab](https://proof-of-treasury.vercel.app/treasuries) |
| Coingecko and Solana RPC agree on **1,784 of 1,788** balances | 225 wallets and 1,563 stake accounts on Solana, each read by both and compared to 0.01 SOL. | [How](https://proof-of-treasury.vercel.app/methodology#read-twice) |
| Three validators hold **65.5%** of the stake | Funds and companies stake 21.09M SOL with 29 validators, 44.1% of it with ones that publish no name. | [Staking](https://proof-of-treasury.vercel.app/staking) |
<!-- /figures:data -->

## Beyond Solana

The same check runs on Bitcoin, EVM chains and Hyperliquid. Two holders in the [13 December 2026 morning snapshot](https://github.com/friendlyfiree/proof-of-treasury/tree/1d1df96/data/onchain):

- **[El Salvador](https://proof-of-treasury.vercel.app/entity/el-salvador):** Coingecko lists 7,474.37 BTC. The 20 addresses its National Bitcoin Office publishes held 7,863.37 BTC.
- **[AVAX One](https://proof-of-treasury.vercel.app/entity/avax-one):** Coingecko lists 13.8M AVAX. Its C-Chain wallets held 857 AVAX and the six validators it staked through held 7,061,166 AVAX, 51.2% of the figure. The company [reported](https://www.globenewswire.com/news-release/2026/11/12/3402223/0/en/avax-one-reports-third-quarter-2026-financial-and-operating-results.html) 14,170,184 AVAX and equivalents at 30 Sep 2026, about 99.7% of it staked.

A difference can come from the date of a figure, from custody the addresses do not show, or from addresses not traced yet.

## Why it looks like a terminal

Everything here is a comparison: what a fund reports, what its addresses hold, what that is worth, what moved since yesterday, for dozens of holders at once. Cards with one big number each would turn that into a long scroll. A dense table with fixed-width digits fits one screen, and a gap between two figures shows as a gap in the column. People who trade these funds read tables like this all day.

ETF data also travels as screenshots. A panel keeps its title, its data credit and a short code (`COST`, `MKT`, `VAL`) inside its own frame, so a cropped image still says what it shows, and typing the code on the site brings the panel back.

The keyboard is optional. F1 to F4 switch sections and `/` opens the command line, but everything can be clicked, and on a phone the panels stack in one column. Gains, losses and statuses carry a sign or a word, never color alone.

## How Coingecko API is used

Coingecko is the first source for every figure it can give: what companies and governments report, what SOL cost on the day each lot reached an ETF, and the first balance reading of the Solana wallets and stake accounts and of the EVM wallets it covers, which an RPC node then checks. 14 endpoints are in use. Without them there would be no entry price for the ETFs and no list of companies worth less than their crypto. Press X on any page and each figure shows the endpoint behind it, as in GIF 4.

| Endpoint | What the site does with it |
| --- | --- |
| `/companies/public_treasury/{coin}`, `/public_treasury/{entity_id}` | holdings, cost, mNAV and share count of every treasury company, and what governments hold |
| `/entities/list` | company ids, and government ids with `entity_type=government`: the ids our JSON feed uses, so a Coingecko page could show the on-chain check next to its own figure |
| `/public_treasury/{entity_id}/transaction_history` | each purchase and sale with its filing: average cost, purchase charts, the age of the record |
| `/public_treasury/{entity_id}/solana/holding_chart` | reported SOL over time, drawn with the on-chain line |
| `/coins/{coin}/market_chart` (daily) | the price of each ETF lot on its arrival day, and of trades filed without a dollar value |
| `/coins/{coin}/market_chart` (hourly) | the value of each transfer at its own hour, the price line on the flow card |
| `/simple/price` | live prices for the total, the ticker and mNAV, through a server route that keeps the key and caches for 60 s |
| `/coins/markets` | circulating supply, for the share of all SOL held |
| `/onchain/wallets/{address}/balances` | the first reading of the Solana wallets and stake accounts and of the EVM wallets it covers |
| `/onchain/networks/{network}/wallets/{address}/transfers` | the wallets' SOL and token moves, compared with our own reading move by move |
| `/onchain/networks/solana/tokens/multi` | prices of liquid staking tokens |
| `/onchain/networks/solana/tokens/{address}/top_holders` | where a company's wallets rank among the holders of its staking token |
| `/rwas/{id}` | the on-chain price of the tokenized shares of treasury companies |
| `/news` | headlines about the SOL ETFs on the ETF page, and about a holder on its own page |

The wallet transfers hold more than their documentation says. [The docs](https://docs.coingecko.com/reference/wallet-token-transfers) list native SOL as not supported yet, but the endpoint already returns it: in the [13 December 2026 morning snapshot](https://github.com/friendlyfiree/proof-of-treasury/blob/1d1df96/data/coingecko/transfers.json) it gave us 595 native SOL transfers from the last 30 days, Fidelity's 154,439 SOL among them. We compare it with a Solana node all the same. 143 transactions reached us from both, and all 143 matched in direction and amount, to 0.01 SOL. For stake accounts the endpoint returns nothing, so those moves come from RPC.

The same client runs on a Pro or a free Demo key (`COINGECKO_API_PLAN`). More in [docs/coingecko.md](docs/coingecko.md). Other sources, credited where they show: issuer pages, SoSoValue (US daily flows and premium to NAV), Alpha Vantage (closing share prices), DB-IP (validator countries).

Powered by [Coingecko API](https://www.coingecko.com/en/api?utm_source=proof-of-treasury&utm_medium=referral)

## How Solana is used

A staking fund's SOL does not show up in a wallet balance. It sits in stake accounts, up to a few hundred per fund, so the work is to find every account a fund's keys control and follow it through splits, merges and handovers. Any Solana mainnet RPC works.

<!-- figures:readings -->
Balances are read more than once. Coingecko's wallet API and a Solana node each read 225 wallets and 1,563 stake accounts, and they agree on 1,784 of 1,788. Your browser can then read all 1,725 accounts of the SOL ETFs again, live from Solana.
<!-- /figures:readings -->

The four that differ in the [13 December morning snapshot](https://github.com/friendlyfiree/proof-of-treasury/blob/1d1df96/data/coingecko/solana-wallets.json) are VanEck stake accounts, 0.04 SOL apart each. A staking reward had reached the chain and Coingecko's copy had not caught up yet. Asked again the same morning, all four matched.

| RPC method | What the site does with it |
| --- | --- |
| `getProgramAccounts` (Stake program) | finds the stake accounts of each traced key, by withdraw authority |
| `getMultipleAccounts` | type, balance and stake state of every address, also for the count in your browser |
| `getTokenAccountsByOwner` | liquid staking tokens, valued from the stake pool when their market is thin |
| `getSignaturesForAddress`, `getTransaction` | a fund's moves, netted over its own accounts so internal transfers cancel out |
| `getTransactionsForAddress` | the full history of every ETF stake account, to date each lot of SOL |
| `getInflationReward` | staking income per account and epoch |
| `getVoteAccounts`, `getClusterNodes` | the validators behind the stake: name, commission, country |
| `getLeaderSchedule`, `getBlockProduction`, `getBlocks`, `slotSubscribe` | the blocks those validators make or skip, live |

The count in your browser goes through `/api/rpc`, a proxy that passes on read calls only, because public Solana nodes refuse account reads from a browser. On Bitcoin and the EVM chains the browser calls public nodes directly. More in [docs/solana.md](docs/solana.md).

## Run it

Node 22.18 or later. No keys: the repository holds a snapshot of the data.

```
git clone https://github.com/friendlyfiree/proof-of-treasury.git
cd proof-of-treasury
npm ci
npm run build
npm start
```

Open http://localhost:3000 (`npm start -- -p 3001` if the port is taken). The install takes about a minute, the build about two. Prices stay at the snapshot, and the browser checks work against public nodes.

For fresh data, copy `.env.example` to `.env`, fill in a Coingecko key and a Solana RPC URL, and run `npm run refresh`. The file explains each variable; the optional ones add the US funds' flows and closing prices.

`npm run test:analytics` checks the rules behind the figures on fixed inputs: the 98% to 102% match band, a missing figure shown as a dash rather than 0%, the dollar value of a treasury purchase with no division by zero, which stake accounts count, and that no address is attributed twice. It uses Node's built-in test runner and needs no keys. `npm run check:entry-prices` recomputes the ETF entry prices from the stored arrivals and daily SOL prices, and checks every figure in `data/derived/underwater.json` against them.

## How it is built

```mermaid
flowchart LR
  CG["Coingecko API"] --> P
  IS["Issuer pages"] --> P
  REG["data/registry<br/>traced addresses and evidence"] --> P
  SOL["Solana RPC"] --> P
  OC["Bitcoin and EVM nodes"] --> P
  P["pipeline/<br/>twice a day"] --> D[("data/<br/>JSON")]
  D --> S["Next.js site"]
  S --> B["Your browser"]
  B -->|live count| R["/api/rpc<br/>read calls only"] --> SOL
  B -->|live count| OC
  B -->|live prices| PR["/api/prices"] --> CG
```

A GitHub Action runs the pipeline twice a day and deploys the result. A step that fails keeps its last good data, and [`/status.json`](https://proof-of-treasury.vercel.app/status.json) says how each one went. On every pull request `npm run check:site` opens every page at desktop and phone width and fails on a broken link, a console error, overflowing text or a figure that differs between two pages.

- `pipeline/` fetches and writes JSON to `data/`
- `data/registry/` is the research: addresses, evidence, confidence, cases
- `src/` is the site, TypeScript and Next.js, built from `data/`
- `scripts/` has the site checks, the GIF recorder and `npm run readme`, which fills the figures in this file from the data

## Limits

- An address is our conclusion unless the holder published it. Each one has its evidence and a confidence level. If you can show that one is wrong, open an issue.
- A low percentage means we have not found the rest yet. It says nothing about the holder. Most smaller treasury companies have no traced address so far and are marked "Not attributed yet".
- US funds book a flow on the trade date and the SOL settles a day or two later, so a single day on the flow card will not equal that day's dollar table.
- ETH staked on the beacon chain is not read, so 3iQ's two ETH funds show less than they hold.

## License

Code: MIT ([LICENSE](LICENSE)). Addresses, evidence and cases in `data/registry/`: CC BY-NC 4.0 ([data/registry/LICENSE.md](data/registry/LICENSE.md)). Data from Coingecko and other sources stays under their own terms. Nothing here is financial advice.
