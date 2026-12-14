import type { Metadata } from "next";
import { purchaseChecks } from "@/lib/data";
import * as f from "@/lib/format";
import { STALE_DAYS, STATUS } from "@/lib/status";

export const metadata: Metadata = {
  title: "Methodology",
  description: "How Proof of Treasury reads holdings: the sources, the statuses and their thresholds, the refresh times and how addresses are attributed.",
};

const H2 = "mt-8 text-xl font-semibold tracking-tight";
const P = "mt-2 text-pretty";

export default function Methodology() {
  const checks = purchaseChecks();
  return (
    <article className="max-w-3xl">
      <h1 className="text-3xl font-semibold tracking-tight">Methodology</h1>
      <p className={`${P} text-muted-foreground`}>Every figure on this site comes from stored data with its source. Nothing is estimated without saying so.</p>

      <h2 className={H2}>Disclosed holdings</h2>
      <p className={P}>
        Treasury companies: holdings, purchase history and the filing behind each purchase come from the Coingecko API (public treasury endpoints). When
        Coingecko reports a purchase without a USD value, it is valued at that day&apos;s SOL price from Coingecko and marked as such.
        {checks ? (
          <>
            {" "}
            Of the {f.num(checks.trades)} trades read, {f.num(checks.filled)} were valued this way, and {f.num(checks.replaced)} whose Coingecko value
            implied a price more than 2x off that day&apos;s price were valued at that price instead.
          </>
        ) : null}
      </p>
      <p id="sol-share" className={P}>
        Share of all SOL: the circulating supply comes from Coingecko&apos;s /coins/markets. The companies&apos; share is the SOL Coingecko reports for
        them over that supply, checked against Coingecko&apos;s own market cap dominance for them; with the ETFs adds each fund&apos;s issuer figure;
        visible on-chain is the SOL found at attributed Solana addresses, the same total the home page map shows.
      </p>
      <p id="tokenized" className={P}>
        Tokenized shares: eleven holders are listed in Coingecko&apos;s real-world asset data, matched by hand, never by ticker. Their logos
        come from there, and their holder page shows the aggregated on-chain price of their tokenized shares with Coingecko&apos;s mNAV and the
        mNAV at that price, both on Coingecko&apos;s NAV per share. That price still moves when the US market is closed; the exchange price stays
        the main one, and the on-chain price is shown only with $10,000 or more traded in 24 hours and an update in the last day. Tokens issued on
        Solana link to Solscan. Liquid staking token logos come from GeckoTerminal token data.
      </p>
      <p id="news" className={P}>
        In the news: headlines from Coingecko&apos;s news for Solana and Bitcoin, read twice a day and kept for 30 days, title, link, source and
        time only. A headline shows on a holder&apos;s page when it names the holder by a hand-written alias: its full name, its ticker in
        capitals, a weaker name only next to a word that pins it down, or a fund issuer next to Solana and a fund word. The ETF page also takes
        headlines about the SOL ETFs as a group. At most three come from one outlet, and outlets whose pages turn visitors away are left out. Headlines sit in their own
        panel and never next to a figure, since a headline does not explain a number.
      </p>
      <p id="sources" className={P}>
        ETFs and ETPs: the SOL each fund reports holding is read from the issuer every day. Some issuer websites block automated requests; their
        figures are copied by hand from the issuer page, with the date and link, and marked as recorded by hand.
      </p>

      <h2 className={H2}>On-chain holdings</h2>
      <p className={P}>
        Wallets are attributed to a company or fund by an on-chain analyst, each with its evidence and a confidence level. The confidence is not computed: it says how the address was found, 0.9 (90%) for one the analyst checked
        by hand against the holder&apos;s own figures or transactions, 0.85 for one accepted as the twin of such an address, and 0.8 for one found by a rule
        written for that fund and not checked one by one. For every attributed
        address, the site reads Solana mainnet: native SOL in wallets, stake accounts attributed directly, stake accounts whose withdraw
        authority is an attributed wallet, and liquid staking tokens (valued at their Coingecko price relative to SOL, or, for a token that trades only in a near-empty pool such as Forward Industries&apos; fwdSOL, at the SOL its stake pool holds per token).
        For a company that runs its own liquid staking token, its page names where its wallets rank among Coingecko&apos;s top 20 holders of that
        token and the share of supply they hold; Coingecko gives no labels for Solana holders, so the match with the attributed wallets is ours.
      </p>
      <p className={P}>
        Each holder&apos;s page says why its addresses are attributed to it: a short summary of the analyst&apos;s case and the checks behind it, such
        as a seed deposit that equals the seed in the prospectus or a share count rebuilt from the chain that equals the one in a filing, each with
        a link to the transaction and the filing. The same panel shows how the attribution holds up against every new disclosed figure.
      </p>
      <p className={P}>
        Coverage is on-chain SOL divided by disclosed SOL. A disclosed figure is compared with the chain on its own date: the first daily snapshot in
        the two days after its as-of date, taken once the holder&apos;s addresses were attributed. Without such a snapshot it is compared with
        today&apos;s total, which is what the on-chain columns show. When that total is short of an older fund figure, the balance of the figure&apos;s own
        date is worked back from the chain: today&apos;s total with every later move into or out of the fund&apos;s addresses undone. If that balance
        matches the figure, the status says so with its date (&ldquo;Matched 1 Oct 2026&rdquo;): the rest left after the report. A fund figure is marked OLD once more than 3 US business days have passed since
        its as-of date. Each holder gets one of these statuses. A low coverage means some custody wallets are not
        attributed yet. It is never a finding about the company or fund.
      </p>
      <ul className="mt-2 list-disc space-y-1 pl-5 text-pretty">
        {(["matches", "above", "partial", "not_found", "not_attributed", "zero", "no_figure"] as const).map((k) => (
          <li key={k}>
            <span className="font-medium">{STATUS[k].label}.</span> {STATUS[k].note}
          </li>
        ))}
      </ul>
      <p className={P}>
        A disclosed figure more than {STALE_DAYS} days older than the on-chain read keeps its status and carries its date as a tag next to it, as in
        &ldquo;Above, figure 15 Jun 2026&rdquo;: the comparison says less about today, but what is at the addresses still shows.
      </p>
      <p className={P}>
        VERIFY LIVE on a proof page has your own browser read the same addresses again, including each liquid staking token account and the stake
        pool&apos;s SOL per token, and compare the sum with the daily read. A difference within 0.5% counts as the same holdings.
      </p>
      <p id="monitor" className={P}>
        The SOL ETF monitor on the ETF tab does the same for every SOL ETF at once: your browser reads all their stake accounts and wallets, 100
        a call, every 5 minutes while the page is open. Each stake account&apos;s delegation is read against the current epoch (the slot divided by
        432,000), which shows the SOL activating, unstaking or sitting in stake accounts without a delegation. A fund whose sum moved more than
        0.5% from the daily read shows the difference as a fact about its known accounts, not as an inflow or outflow: custodians split stake into
        new accounts, and only the twice-daily read finds those by the fund&apos;s keys.
      </p>
      <p id="market" className={P}>
        The US market tab on the ETF page shows each US spot SOL ETF as the market sees it. The closing share price and its change from the previous
        close come from Alpha Vantage, read once a day after the close. The day&apos;s net flow (creations less redemptions, in USD), net assets,
        value traded and premium or discount to NAV come from SoSoValue, as the funds report them the next day; a flow the fund did not publish shows as
        not published, never as 0. A flow is turned into SOL at Coingecko&apos;s SOL price of the 4 pm New York close, so it is close to, not exactly,
        the SOL the fund bought or sold. These are reported figures: the SOL moving in the funds&apos; own wallets is read on Solana and shown on the
        staking tab.
      </p>
      <p id="flow-control" className={P}>
        The flow check on the ETF page looks for each US fund&apos;s reported flow in that fund&apos;s own transfers. As a control, the 8 December
        flows were also looked for in every other traced fund&apos;s transfers, with the same rule. Three of the four funds matched at their own
        addresses; one of the twelve other pairings matched as well: Fidelity&apos;s outflow came within 1.84% of three Bitwise transfers, the
        ones that settled Bitwise&apos;s own 9 December flow. A size match alone does not show who owns a wallet; it holds weight together with
        addresses committed before the flow. This is one day, run after the results were known, so it gives no error rate.{" "}
        <code>node scripts/flow-control.mjs</code> runs it again on the committed data.
      </p>
      <p id="read-twice" className={P}>
        Wallet balances come from Coingecko&apos;s on-chain wallet balances API: native SOL plus liquid staking tokens, each at the same SOL per
        token. Solana RPC reads every wallet too, as the check. Where Coingecko has no reading, or the two differ by 0.01 SOL or more (a millionth
        of a token), the RPC reading counts, and each address on a holder&apos;s page names the reading it counts and why. The SOL in stake accounts
        is read the same way: Solana RPC finds the accounts a fund&apos;s keys control and reads their stake state, Coingecko reads their balance,
        and the RPC balance is the check.
      </p>

      <h2 className={H2}>Other chains and governments</h2>
      <p className={P}>
        The same check runs for ETFs, treasury companies and governments whose Bitcoin and EVM addresses are attributed: confirmed BTC through the
        public Esplora API, ETH (with stETH, wstETH and WETH), USDT, USDC, AVAX, BNB, WLD and RAIN through Coingecko&apos;s on-chain wallet balances
        API, checked against public RPC nodes the same way, and HYPE through the Hyperliquid API. AVAX that a holder moved on to the
        P-Chain to stake is read there too: P-Chain addresses its wallets exported to, through Avalanche&apos;s Glacier API, and its validators by
        node id. Funds
        are compared with the issuer&apos;s own figure, read daily from its page or API where it publishes one; companies and governments with
        Coingecko&apos;s figure. A government figure covers all its known holdings, so
        one set of wallets usually covers only part of it.
      </p>
      <p className={P}>
        Some Bitcoin custodians move a vault&apos;s coins on to fresh addresses, often split over several of them. For addresses marked so in the
        registry, the daily read follows such a move, an emptied address or a sweep of most of its balance, through every fresh address the coins
        reach, and counts the addresses that hold them now. Busy addresses, such as exchanges, end the walk. Moves along that path are the
        holder&apos;s own, not transfers.
      </p>

      <h2 className={H2}>Latest transfers</h2>
      <p className={P}>
        Each transaction is netted per holder: what reached its attributed addresses minus what left them, so moves between its own addresses cancel
        out. Transfers under $1,000 are left out. All attributed addresses are re-read twice a day; the most recently active ones are checked again every
        few seconds, so new transfers show up as they land. An OUT is coins leaving the attributed addresses to an address not attributed to the
        same holder.
      </p>
      <p id="transfers" className={P}>
        Each holder page lists its transfers of the last 30 days, 1 SOL or more, from Coingecko&apos;s wallet transfers endpoint: native SOL and
        liquid staking tokens of every attributed Solana wallet, read twice a day, each with its transaction hash. Moves Coingecko does not show,
        such as stake account moves, and moves newer than its last run come from Solana RPC and are marked so. Native SOL under 0.01 and tokens the
        site cannot price are left out. A move between two wallets of the same holder shows once, as MOVE; a liquid staking token burned at its pool for SOL shows as REDEEM. Where both sources have a transaction, a difference in its SOL is noted in the pipeline status, not on the page.
      </p>
      <p className={P}>
        Holders on Bitcoin and EVM chains list their transfers of up to the last 180 days: BTC through the public Esplora API, Ethereum through
        Blockscout, RAIN on Arbitrum through Coingecko&apos;s wallet transfers endpoint and AVAX through Routescan. The live feed on the home page
        keeps the last 30 days.
      </p>
      <p className={P}>
        When at least a tenth of a holder&apos;s SOL left its known wallets on one day and has not come back, its page and share image say so
        with the amount and the date. It is a fact about the addresses: where the SOL went is not attributed.
      </p>

      <h2 className={H2} id="entry-prices">
        Entry prices
      </h2>
      <p className={P}>
        The ETF page prices the SOL each fund holds at what SOL cost on the day it arrived. Every transaction of a fund&apos;s custody wallets, stake
        authorities and stake accounts is read over its whole history and netted as above: SOL that came in from addresses the fund does not control
        is an arrival, SOL that left is an outflow, and moves between its own accounts cancel out. A stake account counts as the fund&apos;s from the
        moment it is created for, or handed to, one of the fund&apos;s keys, so what it held for someone else before does not count. A stake account
        outside the fund&apos;s current set that the fund sends SOL to and that sends SOL back, such as an intake account for creations, counts as the
        fund&apos;s too. Arrivals are matched against later outflows, oldest out first, and what is left is priced at Coingecko&apos;s daily SOL price
        for its arrival day (UTC). This is an estimate: the price actually paid for the SOL can differ. Staking rewards and MEV tips, which cost nothing, are left out, and so is Grayscale GSOL, a 2021 trust whose SOL
        predates the ETF. Companies come in at the average cost Coingecko lists for them, and every result is unrealized: it moves with the live price.
      </p>

      <h2 id="staking-income" className={H2}>
        Staking income
      </h2>
      <p className={P}>
        The staking income on the staking page is what Solana paid each holder&apos;s stake accounts in inflation rewards for the last completed epoch,
        read with getInflationReward. MEV tips are not included. The rate a year is simple, not compounded: the epoch&apos;s reward on the stake it was
        paid on, scaled to a year by the epoch&apos;s own length.
      </p>

      <h2 id="blocks" className={H2}>
        Blocks and node countries
      </h2>
      <p className={P}>
        The block tape on the staking page follows Solana&apos;s leader schedule. getLeaderSchedule gives every slot of the epoch to a validator, in
        windows of four; the windows of the validators the funds stake with are drawn in amber, with the funds staked there. The newest slot comes from
        slotSubscribe on a public endpoint, or from getSlot every 2 seconds while the socket is down. Once a window has passed, getBlocks shows which of
        its four slots got a block and which were skipped, and getBlockProduction counts the blocks each validator was due to make and made so far in the
        epoch. A validator&apos;s country is where the gossip address of its node (getClusterNodes) is placed by{" "}
        <a href="https://db-ip.com" className="text-link underline-offset-2 hover:underline">
          IP Geolocation by DB-IP
        </a>{" "}
        (CC BY 4.0): where the server is, not where the company that runs it is based.
      </p>

      <h2 className={H2}>Timing</h2>
      <p className={P}>
        Disclosures are as of the end of their date; on-chain balances are read at a specific slot, shown on each page. Small differences are expected
        from staking rewards and the timing of the two readings.
      </p>

      <h2 className={H2}>Code and data</h2>
      <p className={P}>
        Press X, or SOURCES in the header, to label every figure with what it is read from: the Coingecko endpoint, the Solana RPC method, or the EVM
        RPC, Hyperliquid API, Esplora API, issuer file or wallet registry. Each label links to its docs, and <span className="font-mono">?sources=1</span> opens
        a page with the labels on.
      </p>
      <p className={P}>
        The pipeline and the wallet registry are public in the{" "}
        <a href="https://github.com/friendlyfiree/proof-of-treasury" className="text-link underline-offset-2 hover:underline">
          GitHub repository
        </a>
        , and each refresh keeps its data there as a download for 30 days. Each holder&apos;s check is also published as JSON:{" "}
        <a href="/api/verify" className="text-link underline-offset-2 hover:underline">
          /api/verify
        </a>{" "}
        lists every holder, with companies and governments under their Coingecko entity ids, and ETFs under the site&apos;s ids, as Coingecko has
        none for them.
      </p>
    </article>
  );
}
