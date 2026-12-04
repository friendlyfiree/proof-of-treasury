import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ChainHoldings } from "@/components/chain/chain-holdings";
import { MnavLab } from "@/components/mnav/mnav-lab";
import { SolCompanies } from "@/components/treasury/sol-companies";
import { mnavData } from "@/lib/data";
import * as f from "@/lib/format";
import { type Prices, simulate } from "@/lib/mnav";

export const metadata: Metadata = {
  title: "Treasury companies",
  description: "Every crypto treasury company: mNAV, profit or loss and distance to cost as BTC, ETH, SOL and 18 other coins move. Plus SOL treasuries and governments checked on their own chains.",
};

export default function Treasuries() {
  const data = mnavData();
  if (!data) notFound();
  const px: Prices = Object.fromEntries(Object.entries(data.prices).map(([k, v]) => [k, v.usd]));
  const now = data.companies.map((c) => simulate(c, px, px, { shocks: {}, beta: 1 }));
  const withMnav = now.filter((r) => r.mnavNow !== null);
  const below = withMnav.filter((r) => r.mnavNow! < 1).length;

  return (
    <div className="space-y-14 pb-8">
      <header className="max-w-4xl pt-2 lg:pt-6">
        <h1 className="font-serif text-[30px] leading-[1.1] font-medium text-balance sm:text-[2.5rem]">
          <span className="text-negative">
            {below} of {withMnav.length}
          </span>{" "}
          crypto treasury companies trade below the crypto they hold.
        </h1>
        <p className="mt-5 max-w-3xl text-base leading-relaxed text-muted-foreground">
          An mNAV under 1 means the market values the company at less than its coins. Counted at CoinGecko prices of {f.day(data.fetched_at)}; the lab below re-prices every
          company live and lets you move each coin to see where it crosses mNAV 1 or its cost.
        </p>
      </header>
      <MnavLab data={data} />
      <SolCompanies />
      <ChainHoldings kind="treasury_company" />
      <ChainHoldings kind="government" />
    </div>
  );
}
