# Are the addresses right?

The full form of the tests in the [README](../README.md#are-the-addresses-right), with every figure as it was first published.

It is the first thing to ask about a list like this, so here is a test with numbers that are not ours. US funds reported these flows for 8 December, in dollars. The SOL moved one and two business days later, at addresses we had committed days before: Morgan Stanley's on [3 December](https://github.com/friendlyfiree/proof-of-treasury/commit/77f7bbb), Bitwise's on [4 December](https://github.com/friendlyfiree/proof-of-treasury/commit/fe1a653), Fidelity's on [5 December](https://github.com/friendlyfiree/proof-of-treasury/commit/20e41c3). Fidelity's [annual report](https://www.sec.gov/Archives/edgar/data/2063380/000119312526123930/fsol-20251231.htm) describes next-business-day delivery for in-kind creations and delivery by the second business day for redemptions, with other times the sponsor can set; the transfers here match the reported flows in direction and approximate value, not in exact timing.

| Fund | Reported for 8 Dec | Moved on Solana | USD per SOL |
| --- | --- | --- | --- |
| Fidelity FSOL | -$9,269,415 | [154,439 SOL out](https://solscan.io/tx/24DaHxZEMoKiCWH5DBkLwSpBDoEVio6EdaTm4XM4V3LXn2jAR17JwBpmbZmmHFivvFQUjvUDi3vtSYopDwAAwKZY), 10 Dec 17:58 UTC | 60.02 |
| Bitwise BSOL | -$2,501,704 | [41,685 SOL out](https://solscan.io/tx/2ssxjPCuvRHZk4CPTpdm4KoA5RU4fEjELiMi47ohWxSfMwJN8KsxNpRqT4Wf57QzCqW2NmcwWeRaJoR67AxeirSd), 9 Dec 20:24 UTC | 60.01 |
| Morgan Stanley MSOL | +$162,611 | [2,711 SOL in](https://solscan.io/tx/3QCg15Ep7ybjpKGi2d5ZqH283JFC1D4TFzgNsQzRU4bL9sCRGQpRH2wSVt6gYmb9iwPGvDgBP18KqjkkW9nH6toE), 9 Dec 16:44 UTC | 59.99 |

Divide the dollars by the SOL, and three issuers land on the same price to within three cents. Coingecko had SOL at $59.89 at that day's New York close. Grayscale's smaller outflow (-$0.4M) fits only in part: 3,947 SOL left on 10 December. Canary's SOLC (-$0.2M), the fifth US fund with a flow that day, is not among the funds traced here. The test also runs the other way: Fidelity reported +$3,507,845 for 10 December, and [59,414 SOL came in](https://solscan.io/tx/2wJWYfGfjuCJpiwdykqLCvs8BfzKJ5WEiNhBuQBjFLYCMLBDuY298y3LgHGnjndEbuqWggowvrVC4J6ceGBGmwAN) on 11 December at 22:59 UTC: $59.04 a SOL, against a close of $58.86 on the 10th. The reported flows are in `data/market/history`, and [Farside](https://farside.co.uk/sol/) shows the same day in millions.

A second test uses a company. We committed a Forward Industries wallet on [4 December](https://github.com/friendlyfiree/proof-of-treasury/commit/fe1a653). On 7 December [636,000 SOL left it](https://solscan.io/tx/92dSRzj6TeDMvirLKzk3bNrdSXEHc3k44WyMrAAYDyfBPh6KbFvM8UsLrNssjAMbgBzYdk2HDcSTYx6iLQKFJMh) in one transaction at 16:26 UTC, and the [8 December snapshot](https://github.com/friendlyfiree/proof-of-treasury/blob/548e678/data/coingecko/transfers.json) recorded it from both Coingecko and a Solana node. Forward's [8-K](https://www.sec.gov/Archives/edgar/data/38264/000168316826009393/forward_8k.htm), signed on 9 December, reports a loan of about $31.6 million drawn from FalconX on 7 December and secured by 636,000 SOL. The filing does not name the receiving wallet.

## The same flows against the wrong fund

A match is only worth something if the wrong addresses do not match too. So we ran the 8 December flows of the four traced US funds against each fund's transfers, with the daily check's own rule: SOL at Coingecko's 4 pm New York close, the fund's transfers up to three business days later, up to three legs, within 2%. Three of the four matched at their own addresses (Grayscale did not, as above). One of the twelve other pairings matched too: Fidelity's -$9,269,415 came within 1.84% of three Bitwise transfers (13,905 + 118,429 + 19,586 SOL), the same three that settled Bitwise's own 9 December flow. No other pairing came within 2%.

So an amount alone does not show who owns a wallet; it carries weight together with addresses committed before the flow, and the daily check uses a transfer for one match only. This is one day, run after the results were known, and the pairings share the same transfers, so it is not an error rate. `node scripts/flow-control.mjs` runs it again from the data as committed at [ea30489](https://github.com/friendlyfiree/proof-of-treasury/commit/ea304895494f210faf875df33a935f84e58b3561), with each input checked by its SHA-256.

## Two readings of every balance

Coingecko's wallet API and a Solana node each read every traced wallet and stake account, compared to 0.01 SOL. In the [13 December morning snapshot](https://github.com/friendlyfiree/proof-of-treasury/blob/1d1df96/data/coingecko/solana-wallets.json) four of 1,563 stake accounts differed: VanEck stake accounts, 0.04 SOL apart each. A staking reward had reached the chain and Coingecko's copy had not caught up yet. Asked again the same morning, all four matched. How the two readings are compared is on the [methodology page](https://proof-of-treasury.vercel.app/methodology#read-twice).

## Beyond Solana

The same check runs on Bitcoin, EVM chains and Hyperliquid. Two holders in the [13 December 2026 morning snapshot](https://github.com/friendlyfiree/proof-of-treasury/tree/1d1df96/data/onchain):

- **[El Salvador](https://proof-of-treasury.vercel.app/entity/el-salvador):** Coingecko lists 7,474.37 BTC. The 20 addresses its National Bitcoin Office publishes held 7,863.37 BTC.
- **[AVAX One](https://proof-of-treasury.vercel.app/entity/avax-one):** Coingecko lists 13.8M AVAX. Its C-Chain wallets held 857 AVAX and the six validators it staked through held 7,061,166 AVAX, 51.2% of the figure. The company [reported](https://www.globenewswire.com/news-release/2026/11/12/3402223/0/en/avax-one-reports-third-quarter-2026-financial-and-operating-results.html) 14,170,184 AVAX and equivalents at 30 Sep 2026, about 99.7% of it staked.

A difference can come from the date of a figure, from custody the addresses do not show, or from addresses not traced yet.
