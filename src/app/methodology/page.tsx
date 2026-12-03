import type { Metadata } from "next";

export const metadata: Metadata = { title: "Methodology" };

const H2 = "mt-8 text-xl font-semibold tracking-tight";
const P = "mt-2 text-pretty";

export default function Methodology() {
  return (
    <article className="max-w-3xl">
      <h1 className="text-3xl font-semibold tracking-tight">Methodology</h1>
      <p className={`${P} text-muted-foreground`}>Every figure on this site comes from stored data with its source. Nothing is estimated without saying so.</p>

      <h2 className={H2}>Disclosed holdings</h2>
      <p className={P}>
        Treasury companies: holdings, purchase history and the filing behind each purchase come from the CoinGecko API (public treasury endpoints). When
        CoinGecko reports a purchase without a USD value, it is valued at that day&apos;s SOL price from CoinGecko and marked as such.
      </p>
      <p className={P}>
        ETFs and ETPs: the SOL each fund reports holding is read from the issuer every day. Some issuer websites block automated requests; their
        figures are copied by hand from the issuer page, with the date and link, and marked as recorded by hand.
      </p>

      <h2 className={H2}>On-chain holdings</h2>
      <p className={P}>
        Wallets are attributed to a company or fund by an on-chain analyst, each with its evidence and a confidence level. For every attributed
        address, the site reads Solana mainnet through RPC: native SOL in wallets, stake accounts attributed directly, stake accounts whose withdraw
        authority is an attributed wallet, and liquid staking tokens (valued at their CoinGecko price relative to SOL).
      </p>
      <p className={P}>
        Coverage is on-chain SOL divided by disclosed SOL. 98% or more is shown as verified on-chain. A lower figure means some custody wallets are not
        attributed yet. It is never a finding about the company or fund.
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
