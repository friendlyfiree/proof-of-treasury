import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { FlowCardPage } from "@/components/flows/flow-card";
import { FLOW_WINDOWS, type FlowWindow, WINDOW_LABEL, flowCard } from "@/lib/flow-card";
import * as f from "@/lib/format";

export const dynamicParams = false;

export function generateStaticParams() {
  return FLOW_WINDOWS.map((w) => ({ w }));
}

type Props = { params: Promise<{ w: string }> };

const SPAN: Record<FlowWindow, string> = { "24h": "24 hours", "7d": "7 days", "30d": "30 days" };
const isWindow = (w: string): w is FlowWindow => (FLOW_WINDOWS as readonly string[]).includes(w);

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const w = (await params).w;
  const d = flowCard();
  if (!isWindow(w) || !d) return { title: "Not found" };
  const t = d.total[w];
  const net = Math.round(t.net);
  return {
    title: `SOL ETF flows, ${WINDOW_LABEL[w]}`,
    description: `${net > 0 ? "+" : ""}${f.num(net)} SOL net ${net >= 0 ? "into" : "out of"} ${d.funds.length} SOL ETFs in the last ${SPAN[w]}, read on Solana: ${f.num(Math.round(t.in))} SOL in, ${f.num(Math.round(t.out))} SOL out.`,
  };
}

export default async function FlowsPage({ params }: Props) {
  const w = (await params).w;
  const d = flowCard();
  if (!isWindow(w) || !d) notFound();
  return (
    <div className="space-y-4 py-2">
      <p className="text-[12px] tracking-wider text-muted-foreground">
        <Link href="/" className="hover:text-foreground">
          HOME
        </Link>{" "}
        / FLOWS / {WINDOW_LABEL[w]}
      </p>
      <FlowCardPage data={d} initial={w} />
      <p className="mx-auto max-w-[880px] font-sans text-[13px] text-muted-foreground">
        How a fund&apos;s moves are read: <Link href="/methodology" className="text-link hover:underline">methodology</Link>. Every move of a fund, with its transaction, is on its page and in the{" "}
        <Link href="/staking#flow" className="text-link hover:underline">flow tape</Link>.
      </p>
    </div>
  );
}
