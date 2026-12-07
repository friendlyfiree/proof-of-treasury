import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { MnavLab } from "@/components/mnav/mnav-lab";
import { ChainHoldings } from "@/components/chain/chain-holdings";
import { SolCompanies } from "@/components/treasury/sol-companies";
import { coinHeads, mnavData } from "@/lib/data";

export const metadata: Metadata = {
  title: "Treasury companies",
  description: "Move BTC, ETH, SOL and 17 other coin prices and see every crypto treasury company's mNAV, profit or loss, and how far it is from cost and from mNAV 1. Plus treasury companies and governments checked on their own chains.",
};

export default function MnavPage() {
  const data = mnavData();
  if (!data) notFound();
  return (
    <div className="space-y-3">
      <MnavLab data={data} heads={coinHeads()} />
      {/* below the first screen: laid out once scrolled near, so the first paint does not wait for these tables */}
      <div className="[content-visibility:auto] [contain-intrinsic-size:auto_1200px]">
        <SolCompanies />
      </div>
      <div className="[content-visibility:auto] [contain-intrinsic-size:auto_620px]">
        <ChainHoldings kind="treasury_company" i={4} />
      </div>
      <div className="[content-visibility:auto] [contain-intrinsic-size:auto_620px]">
        <ChainHoldings kind="government" i={5} />
      </div>
    </div>
  );
}
