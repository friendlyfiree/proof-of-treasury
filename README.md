# Proof of Treasury

**SOL ETFs and treasury companies say how much crypto they hold. This site finds the coins on-chain, puts the two numbers side by side, and lets your own browser redo the count.**

<!-- figures:intro -->
Treasury trackers repeat the figures that holders disclose. This site checks those figures against the chain, at addresses we traced ourselves, for 16 SOL ETFs as well as the companies. Of the 21.02M SOL that the ETFs report, 20.75M sits at those addresses, each published with its evidence and the date it entered git. Coingecko's API supplies the companies' reported holdings, the SOL price on the day each lot arrived and a first balance reading of every Solana and EVM wallet it covers, and RPC nodes check each reading.
<!-- /figures:intro -->

[Live site](https://proof-of-treasury.vercel.app) · [Demo video, 2:51](https://youtu.be/6RI_Yqixpok) · [On X](https://x.com/aksusarya_eth/status/2131997615667728625) · [Methodology](https://proof-of-treasury.vercel.app/methodology) · [JSON feed](https://proof-of-treasury.vercel.app/api/verify)

For SOL holders, fund investors, traders, journalists and analysts. No block explorer needed. Free, with no account and no wallet. Built for Coingecko's Long Tail hackathon, Analytics track, from a first commit on 3 December 2026.

![Proof of Treasury home page](docs/gifs/live-home.gif)

*GIF 1, the home page: each tile is a SOL ETF, filled to the share of its reported SOL found at its addresses. Replay brings in the latest real transfers, then the list shows the moves of the ETFs, the treasury companies and the governments.*

## Try it in a minute

- **[Count the coins yourself](https://proof-of-treasury.vercel.app/etfs?verify=1#mon).** Your browser re-reads every account of the 16 SOL ETFs on Solana in about three seconds.
- **[See where the SOL went](https://proof-of-treasury.vercel.app/flows/7d).** A week of ETF flows on one card, ready to post.
- **[Ask why an address is Fidelity's](https://proof-of-treasury.vercel.app/entity/fidelity-fsol#why).** The fund reported $9.27M out for 8 December, and two days later 154,439 SOL left its wallet. [The test below](#are-the-addresses-right) does the sums for Fidelity, Bitwise and Morgan Stanley.
- **[See reported flows found on chain](https://proof-of-treasury.vercel.app/etfs#flowcheck).** Each US fund's reported dollar flow is turned into SOL at Coingecko's close and looked for in the fund's own transfers. Matches, failures and open results are all listed.
- **[Check the treasury companies](https://proof-of-treasury.vercel.app/treasuries).** Their SOL is checked at their addresses too, next to the mNAV Lab.

## The problem

<!-- figures:problem -->
The 16 SOL ETFs and ETPs traced here say they hold 21.02M SOL, and 24 public companies another 18.82M: **6.70% of all circulating SOL** (13 Dec 2026), and by October the US funds alone had taken in a net $1.58B ([The Block](https://www.theblock.co/news/markets/2026-10-10-ether-etfs-extend-outflow-streak-to-nine-days-as-solana-funds-snap-record-14-week-inflow-run-418215)). Each figure is a number on a web page or in a filing, and hard to check:

- Addresses are rarely published. Strategy, the largest treasury company, calls publishing them "a bad idea" ([The Block](https://www.theblock.co/post/355811/strategy-saylor-onchain-proof-of-reserves-bad-idea-security-threats-lack-of-liabilities)). Bitwise, the first US bitcoin ETF issuer to share one ([CoinDesk](https://www.coindesk.com/markets/2024/01/24/bitwise-becomes-first-spot-bitcoin-etf-provider-to-provide-wallet-address)), later took its list of nearly 90 down for an accounting firm's confirmation ([CoinDesk](https://www.coindesk.com/business/2025/07/15/bitwise-adds-proof-of-reserves-for-bitcoin-ether-etfs)). All 16 SOL funds here had to be traced.
- The figures age. For half of the 24 companies, Coingecko's newest recorded purchase or sale is at least 355 days old. Fidelity's fund page gives no SOL count; the last is in a filing for 30 Sep 2026, and 265,373 SOL net has left its addresses since.
- Eight of the 16 funds' figures are copied by hand, because their pages turn scripts away or the figure is only in a filing.
- Daily flows arrive as posts on X, in dollars and for the US funds only. [Farside's table](https://farside.co.uk/sol/) has seven funds.
<!-- /figures:problem -->

## Are the addresses right?

Here is a test with numbers that are not ours. US funds report daily flows in dollars. The SOL behind their flows for 8 December moved one or two business days later, at addresses we had committed days before: Morgan Stanley's on [3 December](https://github.com/friendlyfiree/proof-of-treasury/commit/77f7bbb), Bitwise's on [4 December](https://github.com/friendlyfiree/proof-of-treasury/commit/fe1a653), Fidelity's on [5 December](https://github.com/friendlyfiree/proof-of-treasury/commit/20e41c3).

| Fund | Reported for 8 Dec | Moved on Solana | USD per SOL |
| --- | --- | --- | --- |
| Fidelity FSOL | -$9,269,415 | [154,439 SOL out](https://solscan.io/tx/24DaHxZEMoKiCWH5DBkLwSpBDoEVio6EdaTm4XM4V3LXn2jAR17JwBpmbZmmHFivvFQUjvUDi3vtSYopDwAAwKZY), 10 Dec 17:58 UTC | 60.02 |
| Bitwise BSOL | -$2,501,704 | [41,685 SOL out](https://solscan.io/tx/2ssxjPCuvRHZk4CPTpdm4KoA5RU4fEjELiMi47ohWxSfMwJN8KsxNpRqT4Wf57QzCqW2NmcwWeRaJoR67AxeirSd), 9 Dec 20:24 UTC | 60.01 |
| Morgan Stanley MSOL | +$162,611 | [2,711 SOL in](https://solscan.io/tx/3QCg15Ep7ybjpKGi2d5ZqH283JFC1D4TFzgNsQzRU4bL9sCRGQpRH2wSVt6gYmb9iwPGvDgBP18KqjkkW9nH6toE), 9 Dec 16:44 UTC | 59.99 |

The three prices land within three cents of each other and near Coingecko's New York close of $59.89. Direction and size match, and the one or two day gap is settlement. It works the other way too: Fidelity reported +$3,507,845 for 10 December, and [59,414 SOL came in](https://solscan.io/tx/2wJWYfGfjuCJpiwdykqLCvs8BfzKJ5WEiNhBuQBjFLYCMLBDuY298y3LgHGnjndEbuqWggowvrVC4J6ceGBGmwAN) the next day: $59.04 a SOL, against a close of $58.86.

A company passes too. On 7 December [636,000 SOL left](https://solscan.io/tx/92dSRzj6TeDMvirLKzk3bNrdSXEHc3k44WyMrAAYDyfBPh6KbFvM8UsLrNssjAMbgBzYdk2HDcSTYx6iLQKFJMh) a Forward Industries wallet we committed on [4 December](https://github.com/friendlyfiree/proof-of-treasury/commit/fe1a653). Forward's [8-K](https://www.sec.gov/Archives/edgar/data/38264/000168316826009393/forward_8k.htm) reports a loan of about $31.6 million drawn from FalconX that day, secured by 636,000 SOL. The filing does not name the receiving wallet.

[The full test](docs/evidence.md) adds Grayscale's and Canary's flows, Fidelity's settlement terms and a control: run against the other funds' transfers, the same flows matched only 1 pairing of 12 (`node scripts/flow-control.mjs`).

The site now runs this test on every reported US flow and keeps the results, failures included: [see them below](#see-reported-flows-found-on-chain).

## What the data says

<!-- figures:data -->
The data in this repository, as of 13 Dec 2026, 21:37 UTC: Solana slot 481,149,561, Coingecko prices of 20:53 UTC. `npm start` shows these figures; the live site reads everything twice a day, so the links show newer ones.

| Finding | Behind it | Live |
| --- | --- | --- |
| **$6.4B** traced to 2,969 addresses | 55 funds, companies and governments on nine chains. | [Home](https://proof-of-treasury.vercel.app/) |
| **20.75M SOL** at the ETFs' addresses, against 21.02M reported | 14 of 16 funds hold 98% or more of their figure. FSOL reads 88%: its figure is from 30 Sep 2026, and its addresses held 100.9% of it on 1 Oct 2026. NCIQ (60%) is not fully traced yet. | [ETFs](https://proof-of-treasury.vercel.app/etfs) |
| **-204,835 SOL** net in 7 days | 15 ETFs (all but NCIQ, not fully traced yet): 213,264 SOL in, 418,098 out (-$12.3M). Largest: BSOL -194,087 and FSOL -94,597. | [Flow card](https://proof-of-treasury.vercel.app/flows/7d) |
| The ETFs' SOL arrived when SOL cost **2.1 times** its latest price | An estimated $118.87 a SOL against $57.94: -$1.1B on paper, over the 17.52M SOL whose arrival is dated. Each lot is dated on-chain and priced at Coingecko's SOL price on its day, which can differ from what was paid. | [Entry prices](https://proof-of-treasury.vercel.app/etfs#cost) |
| **21 of 73** treasury companies trade below their crypto | mNAV under 1 on Coingecko, counting the companies of every coin, not only SOL. | [mNAV Lab](https://proof-of-treasury.vercel.app/treasuries), [Cushion](https://proof-of-treasury.vercel.app/treasuries#cush) |
| Three validators hold **64.4%** of the funds' and companies' stake | Funds and companies stake 21.45M SOL with 32 validators, 43.4% with ones that publish no name. | [Staking](https://proof-of-treasury.vercel.app/staking) |
<!-- /figures:data -->

## What you can do here

### Read the day's ETF flows in one click

<!-- figures:flows -->
One button on the home page opens the SOL that went into and out of 15 ETFs (all but NCIQ, not fully traced yet) over 24 hours, 7 days or 30 days, read from their addresses. Nine trade in the US; the other six are listed in Canada, Germany, Sweden and Switzerland, so the usual US tables leave them out.
<!-- /figures:flows -->

![The flow card](docs/gifs/flow-card.gif)

*GIF 2, the flow card over 7 days, 24 hours and 30 days, with Coingecko's SOL price above the bars.*

### Count the coins yourself

<!-- figures:verify -->
Type `verify etfs` or press the button on the home page: your browser re-reads all 1,755 accounts of the 16 SOL ETFs and stamps each fund whose total matches our latest read. Every other holder has the same button on its page.
<!-- /figures:verify -->

### Ask why an address belongs to a fund

Type `why msol` (Morgan Stanley's fund, not Marinade's mSOL). Its first deposit, 13,537.5 SOL on 28 July 2026 ([transaction](https://solscan.io/tx/5AQ9zZ8E2kZPrqv9RuDQ4HQxu4oMUT3PmmZfXB3zZm6xLwt2fUUZtCpRjANhk17GAeyjykGcZBPnV6NsECBBkys2)), is the $1M seed in its [prospectus](https://www.sec.gov/Archives/edgar/data/2103547/000110465926086351/tm2534148-9_424b3.htm): 50,000 shares at $20. Later creations arrive in baskets of 10,000 shares. Every traced holder has a case like this.

![why msol](docs/gifs/why-these-addresses.gif)

*GIF 3, `why msol`: the fund's case, then the X key labels each figure with its Coingecko endpoint or Solana RPC method.*

### See reported flows found on chain

![Reported flows found on chain](docs/flow-check.png)

*The flow check on the ETF page: each reported flow, its SOL at Coingecko's close, and whether the fund's own transfers match it.*

### Beyond Solana

The same check runs on Bitcoin, six EVM chains and Hyperliquid. [El Salvador](https://proof-of-treasury.vercel.app/entity/el-salvador)'s 20 published addresses held 7,863.37 BTC on 13 December, against the 7,474.37 Coingecko lists. AVAX One is in [the evidence notes](docs/evidence.md#beyond-solana).

### Why it looks like a terminal

Everything is a comparison across dozens of holders, and a dense table shows a gap as a gap in the column. A cropped screenshot still keeps its panel's title and data credit. [More on the design](docs/design.md).

## How Coingecko API is used

Coingecko is the first source for every figure it can give: reported holdings, the SOL price on the day each lot reached an ETF, and the first balance reading of every wallet it covers, which an RPC node then checks. 14 endpoints are in use, and pressing the X key on any page (or SOURCES in the header) shows the sources behind each panel.

| Endpoint | What the site does with it |
| --- | --- |
| `/companies/public_treasury/{coin}`, `/public_treasury/{entity_id}` | holdings, cost, mNAV and share count of every treasury company, and what governments hold |
| `/entities/list` | company and government ids, used by our JSON feed so a Coingecko page could show the on-chain check |
| `/public_treasury/{entity_id}/transaction_history` | each purchase and sale with its filing: average cost, the age of the record |
| `/public_treasury/{entity_id}/solana/holding_chart` | reported SOL over time, beside the on-chain line |
| `/coins/{coin}/market_chart` (daily) | the price of each ETF lot on its arrival day, and of trades filed without a dollar value |
| `/coins/{coin}/market_chart` (hourly) | the value of each transfer at its own hour |
| `/simple/price` | live prices, through a server route that keeps the key and caches for 60 s |
| `/coins/markets` | circulating supply, for the share of all SOL held |
| `/onchain/wallets/{address}/balances` | the first reading of the Solana wallets, stake accounts and EVM wallets |
| `/onchain/networks/{network}/wallets/{address}/transfers` | the wallets' SOL and token moves, compared with our own reading |
| `/onchain/networks/solana/tokens/multi` | prices of liquid staking tokens |
| `/onchain/networks/solana/tokens/{address}/top_holders` | where a company's wallets rank among holders of its staking token |
| `/rwas/{id}` | the on-chain price of treasury companies' tokenized shares |
| `/news` | headlines about the ETFs and each holder |

The wallet transfers already return native SOL, which [the docs](https://docs.coingecko.com/reference/wallet-token-transfers) list as not supported yet: 595 native SOL transfers in the [13 December 2026 morning snapshot](https://github.com/friendlyfiree/proof-of-treasury/blob/1d1df96/data/coingecko/transfers.json), Fidelity's 154,439 SOL among them. All 143 transactions that a Solana node also read matched in direction and amount, to 0.01 SOL. For stake accounts they show only plain SOL transfers, such as 1 lamport sent to many addresses at once, and not the stake account's creation, deposits or withdrawals, so those moves come from RPC.

The client runs on a Pro or a free Demo key (`COINGECKO_API_PLAN`). On a Demo key the wallet, top-holder and news endpoints keep their last stored data; more in [docs/coingecko.md](docs/coingecko.md). Other sources, credited where they show: issuer pages, SoSoValue (US daily flows and premium to NAV), Alpha Vantage (closing share prices), DB-IP (validator countries).

Powered by [Coingecko API](https://www.coingecko.com/en/api?utm_source=proof-of-treasury&utm_medium=referral)

## How Solana is used

A staking fund's SOL sits in stake accounts, several hundred for some funds, not in a wallet balance. The work is to find every account its keys control and follow it through splits, merges and handovers.

<!-- figures:readings -->
Coingecko's wallet API and a Solana node each read the 235 wallets and 1,583 stake accounts of every traced Solana holder, and they agree on 1,818 of 1,818. Your browser can read the 1,755 that belong to the ETFs again, live from Solana.
<!-- /figures:readings -->

| RPC method | What the site does with it |
| --- | --- |
| `getProgramAccounts` (Stake program) | finds the stake accounts of each traced key, by withdraw authority |
| `getMultipleAccounts` | type, balance and stake state of every address, also for the count in your browser |
| `getTokenAccountsByOwner` | liquid staking tokens, valued from the stake pool when their market is thin |
| `getSignaturesForAddress`, `getTransaction` | a fund's moves, netted so internal transfers cancel out |
| `getTransactionsForAddress` (a Helius method, with standard methods on other nodes) | the history of every ETF stake account, to date each lot of SOL |
| `getInflationReward` | staking income per epoch |
| `getVoteAccounts`, `getClusterNodes`, `getProgramAccounts` (Config program) | the validators behind the stake: commission, country and the name each one publishes on-chain |
| `getLeaderSchedule`, `getBlockProduction`, `getBlocks`, `slotSubscribe` | the blocks those validators make or skip, live |

The pipeline's reads and your browser's count both run on a Helius RPC node, and any Solana mainnet RPC works in its place. Your browser's count goes through `/api/rpc`, a read-only proxy, since public nodes refuse browser account reads. More in [docs/solana.md](docs/solana.md).

## Run it

Node 22.18 or later. No keys: the repository holds a snapshot of the data.

```
git clone https://github.com/friendlyfiree/proof-of-treasury.git
cd proof-of-treasury
npm ci
npm run build
npm start
```

Open http://localhost:3000 (`npm start -- -p 3001` if the port is taken). The install takes about a minute and the build about two; prices stay at the snapshot. For fresh data, copy `.env.example` to `.env`, add a Coingecko key and a Solana RPC URL, and run `npm run refresh`.

`npm run test:analytics` tests the rules behind the figures (the 98% to 102% match band, no address attributed twice) and `npm run check:entry-prices` recomputes the ETF entry prices, both without keys.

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

A GitHub Action runs `pipeline/` twice a day; a failed step keeps its last good data, and [`/status.json`](https://proof-of-treasury.vercel.app/status.json) says how each went. The research is in `data/registry/`. On every pull request `npm run check:site` opens every page at desktop and phone width and fails on a broken link, a console error, overflow or a figure that differs between pages. `npm run readme` fills this file's figures from the data.

## Limits

- Unless the holder published it, an address is our conclusion, shown with its evidence and a confidence level. The confidence is not computed: 0.9 means the analyst checked the address by hand against the holder's own figures or transactions, 0.8 that a rule written for that fund found it. One NCIQ address is at 0.85: a rule found it and the analyst accepted it. If one is wrong, open an issue.
- A low percentage means we have not found the rest yet, and says nothing about the holder. Most smaller treasury companies are marked "Not attributed yet".
- US funds book a flow on the trade date and the SOL settles a day or two later, so one day on the flow card will not equal that day's dollar table.
- Canary's US fund SOLC is not traced yet, so it is not among the 16, and the flow check lists its flows as not traced.
- Beacon-chain ETH is not read, so 3iQ's two ETH funds show less than they hold.

## License

Code: MIT ([LICENSE](LICENSE)). Addresses, evidence and cases in `data/registry/`: CC BY-NC 4.0 ([data/registry/LICENSE.md](data/registry/LICENSE.md)). Data from Coingecko and other sources stays under their own terms. Nothing here is financial advice.
