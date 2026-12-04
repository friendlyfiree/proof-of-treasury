import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { FlowsView } from "@/components/flows/flows-view";
import { flowsData } from "@/lib/data";

export const metadata: Metadata = {
  title: "Flows",
  description: "Real SOL moving into and out of ETF and ETP custody wallets on Solana, with a time-lapse replay.",
};

export default function FlowsPage() {
  const data = flowsData();
  if (!data) notFound();
  return <FlowsView data={data} />;
}
