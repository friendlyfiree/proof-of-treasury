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
    "The mNAV Lab: move BTC, ETH, SOL and 17 other coin prices and see every treasury company's mNAV, profit or loss and Cushion. Plus SOL treasury companies checked at their Solana addresses, and companies and governments checked on their own chains.",
};

export default function MnavPage() {
  const data = mnavData();
  if (!data) notFound();
  return (
    <div className="space-y-3">
      <h1 className="sr-only">Treasury companies: mNAV Lab, Cushion and holdings checked on-chain</h1>
      {/* the mNAV Lab and Cushion first, then what the companies hold at their addresses */}
      <MnavLab data={data} heads={coinHeads()} checks={chainChecks(data.companies.map((c) => c.id))} />
      {/* below the first screens: laid out once scrolled near, so the first paint does not wait for these tables */}
      <div className="[content-visibility:auto] [contain-intrinsic-size:auto_1000px]">
        <SolCompanies />
      </div>
      <div className="[content-visibility:auto] [contain-intrinsic-size:auto_640px]">
        <ChainHoldings kind="treasury_company" i={4} />
      </div>
      <div className="[content-visibility:auto] [contain-intrinsic-size:auto_620px]">
        <ChainHoldings kind="government" i={5} />
      </div>
    </div>
  );
}
