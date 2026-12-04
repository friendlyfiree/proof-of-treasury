import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Methodology",
  description: "Where every figure comes from: issuer pages and CoinGecko for what is reported, Solana mainnet for what is found, and how coverage, average cost, risk and transfers are worked out.",
};

const H2 = "mt-12 font-serif text-2xl font-medium";
const P = "mt-3 text-base leading-relaxed text-pretty";

export default function Methodology() {
  return (
    <article className="max-w-3xl">
      <h1 className="pt-2 font-serif text-[30px] leading-[1.1] font-medium text-balance sm:text-[2.5rem] lg:pt-6">How every figure is made.</h1>
      <p className={`${P} mt-5 text-muted-foreground`}>Every figure on this site comes from stored data with its source. Nothing is estimated without saying so.</p>

      <h2 className={H2}>Reported holdings</h2>
      <p className={P}>
        Treasury companies: holdings, purchase history and the filing behind each purchase come from the CoinGecko API (public treasury endpoints). When
        CoinGecko reports a purchase without a USD value, it is valued at that day&apos;s SOL price from CoinGecko and marked as such.
      </p>
      <p className={P}>
        Average cost is CoinGecko&apos;s cost basis for the company where it has one. Where it has none, it is estimated: the USD paid in the reported
        purchases divided by the SOL they bought, and marked as estimated. The purchase chart shows the same estimate as its average purchase price.
      </p>
      <p className={P}>
        ETFs and ETPs: the SOL each fund reports holding is read from the issuer every day. Some issuer websites block automated requests; their
        figures are copied by hand from the issuer page, with the date and link, and marked as recorded by hand.
      </p>

      <h2 className={H2}>On-chain holdings</h2>
      <p className={P}>
        Wallets are attributed to a company or fund by an on-chain analyst, each with its evidence and a confidence level. For every attributed
        address, the site reads Solana mainnet through RPC: native SOL in wallets, stake accounts attributed directly, stake accounts whose withdraw
        authority is an attributed wallet, and liquid staking tokens, valued at their CoinGecko price relative to SOL, or, when a token trades only in a near-empty pool (Forward Industries&apos; fwdSOL), at the SOL its stake pool holds per token, read on Solana.
      </p>
      <p className={P}>
        Coverage is the SOL found on-chain divided by the SOL reported. 98% or more is shown as verified on-chain. A lower figure means some custody wallets are not
        attributed yet. It is never a finding about the company or fund.
      </p>

      <h2 className={H2}>Validators</h2>
      <p className={P}>
        A validator is named with the name it publishes on-chain. Where it publishes none and takes most of its stake from one fund, it is described as
        that fund&apos;s dedicated validator; otherwise it is shown by its vote address. Commission is the on-chain commission set in its vote account.
      </p>

      <h2 className={H2}>mNAV and risk</h2>
      <p className={P}>
        mNAV is a company&apos;s market value divided by the value of the crypto it holds, at CoinGecko prices. The risk score runs from 0 to 100: half
        how close the holdings are to their cost, half how far the stock trades below the crypto it holds. The mNAV Lab re-prices every company live
        when a coin is moved.
      </p>

      <h2 className={H2}>Other chains and governments</h2>
      <p className={P}>
        The same check runs for ETFs, treasury companies and governments whose Bitcoin and EVM addresses are attributed: confirmed BTC through the
        public Esplora API, ETH (with stETH, wstETH and WETH), USDT, USDC, AVAX, BNB, WLD and RAIN through public RPC nodes, and HYPE through the
        Hyperliquid API. Every EVM reading is checked a second time against CoinGecko&apos;s on-chain wallet balances API for the same addresses. Funds
        are compared with the issuer&apos;s own figure, read daily from its page or API where it publishes one; companies and governments with
        CoinGecko&apos;s figure. A government figure covers all its known holdings, so
        one set of seized-coin wallets usually covers only part of it.
      </p>

      <h2 className={H2}>Latest transfers</h2>
      <p className={P}>
        Each transaction is netted per holder: what reached its attributed addresses minus what left them, so moves between its own addresses cancel
        out. Transfers under $1,000 are left out. All attributed addresses are re-read daily; the most recently active ones are checked again every
        few seconds, so new transfers show up as they land. An OUT is coins leaving the attributed addresses, for a sale, a redemption or a move to an
        address not attributed yet.
      </p>
      <p className={P}>
        Each transfer is valued at CoinGecko&apos;s SOL price for its hour. Its share of the fund is the SOL moved over what the fund reports, or over
        what we found where it reports nothing.
      </p>

      <h2 className={H2}>Timing</h2>
      <p className={P}>
        Disclosures are as of the end of their date; on-chain balances are read at a specific slot, shown on each page. Small differences are expected
        from staking rewards and the timing of the two readings.
      </p>

      <h2 className={H2}>Code and data</h2>
      <p className={P}>
        The pipeline, the wallet registry and every daily snapshot are public in the{" "}
        <a href="https://github.com/friendlyfiree/proof-of-treasury" className="text-link underline-offset-2 hover:underline">
          GitHub repository
        </a>
        , so the git history doubles as the time series.
      </p>
    </article>
  );
}
