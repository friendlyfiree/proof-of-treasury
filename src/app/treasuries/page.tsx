import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { MnavLab } from "@/components/mnav/mnav-lab";
import { ChainHoldings } from "@/components/chain/chain-holdings";
import { SolCompanies } from "@/components/treasury/sol-companies";
import { coinHeads, mnavData } from "@/lib/data";
import { chainChecks } from "@/lib/receipt";

export const metadata: Metadata = {
  title: "Treasury companies",
  description:
    "SOL treasury companies checked at their Solana addresses, and companies and governments checked on their own chains. Plus the mNAV Lab: move BTC, ETH, SOL and 17 other coin prices and see every treasury company's mNAV, profit or loss and Cushion.",
};

export default function MnavPage() {
  const data = mnavData();
  if (!data) notFound();
  return (
    <div className="space-y-3">
      {/* what the companies hold at their addresses first, then the mNAV Lab and Cushion */}
      <header className="flex flex-wrap items-baseline gap-x-4 gap-y-1 px-1">
        <h1 className="font-sans text-[20px] leading-tight font-medium tracking-tight text-balance sm:text-[22px]">Do treasury companies hold the crypto they report?</h1>
        <p className="font-sans text-[13px] text-muted-foreground text-pretty">
          Checked at their addresses on Solana and on their own chains. Below: the mNAV Lab and each company&apos;s{" "}
          <a href="#cush" className="text-link hover:underline">
            Cushion
          </a>
          .
        </p>
      </header>
      <SolCompanies />
      <ChainHoldings kind="treasury_company" i={2} />
      {/* below the first screens: laid out once scrolled near, so the first paint does not wait for the lab */}
      <div className="[content-visibility:auto] [contain-intrinsic-size:auto_1600px]">
        <MnavLab data={data} heads={coinHeads()} checks={chainChecks(data.companies.map((c) => c.id))} />
      </div>
      <div className="[content-visibility:auto] [contain-intrinsic-size:auto_620px]">
        <ChainHoldings kind="government" i={5} />
      </div>
    </div>
  );
}
