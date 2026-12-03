import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { MnavLab } from "@/components/mnav/mnav-lab";
import { BtcHoldings } from "@/components/btc/btc-holdings";
import { SolCompanies } from "@/components/treasury/sol-companies";
import { mnavData } from "@/lib/data";

export const metadata: Metadata = {
  title: "Treasury companies",
  description: "Move BTC, ETH, SOL and 17 other coin prices and see every crypto treasury company's mNAV, profit or loss, and how far it is from cost and from mNAV 1.",
};

export default function MnavPage() {
  const data = mnavData();
  if (!data) notFound();
  return (
    <div className="space-y-3">
      <MnavLab data={data} />
      <SolCompanies />
      <BtcHoldings kind="treasury_company" i={4} />
    </div>
  );
}
