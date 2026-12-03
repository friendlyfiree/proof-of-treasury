import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { MnavLab } from "@/components/mnav/mnav-lab";
import { mnavData } from "@/lib/data";

export const metadata: Metadata = {
  title: "mNAV Lab",
  description: "Move BTC, ETH, SOL and AVAX prices and see each treasury company's mNAV, profit or loss, and how far it is from cost and from mNAV 1.",
};

export default function MnavPage() {
  const data = mnavData();
  if (!data) notFound();
  return <MnavLab data={data} />;
}
