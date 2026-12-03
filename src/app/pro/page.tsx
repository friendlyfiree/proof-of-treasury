import type { Metadata } from "next";
import { ProView } from "@/components/pro/pro-view";

export const metadata: Metadata = {
  title: "Pro",
  description: "Pro pass paid with Solana Pay in USDC or SOL and checked on Solana: bulk downloads of every attributed wallet, flow and treasury company.",
};

export default function ProPage() {
  return <ProView />;
}
