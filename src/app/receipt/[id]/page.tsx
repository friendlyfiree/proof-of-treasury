import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ReceiptActions } from "@/components/receipt/receipt-actions";
import { ReceiptPaper } from "@/components/receipt/receipt-paper";
import { type LiveCheck, VerifyLive } from "@/components/receipt/verify-live";
import { holderCase } from "@/lib/cases";
import { row } from "@/lib/data";
import * as f from "@/lib/format";
import { type Receipt, receipt, receiptIds } from "@/lib/receipt";

export const dynamicParams = false;

export function generateStaticParams() {
  return receiptIds().map((id) => ({ id }));
}

type Props = { params: Promise<{ id: string }> };

const SITE = "https://proof-of-treasury.vercel.app";

/** One sentence with the real numbers, for the page description and the post on X. */
function headline(r: Receipt): string {
  const who = r.ticker ? `${r.name} (${r.ticker})` : r.name;
  const s = r.sections[0];
  if (r.verdict === "custody") return `${who}: ${f.usd(r.usd)} in crypto held at ${f.count(r.addresses, "address", "addresses")} we traced.`;
  if (r.sections.length === 1 && s.disclosed && r.coverage !== null)
    return `${who}: ${f.sol(s.total)} ${s.unit} found on ${s.chain}, ${f.pct(r.coverage)} of the ${f.sol(s.disclosed.amount)} ${s.unit} it ${s.disclosed.as_of ? `reported on ${f.day(s.disclosed.as_of)}` : "reports"}.`;
  if (r.coverage !== null) return `${who}: ${f.usd(r.usd)} found on-chain, ${f.pct(r.coverage)} of what it reports.`;
  return `${who}: ${f.usd(r.usd)} found on-chain at ${f.count(r.addresses, "address", "addresses")} we traced.`;
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const r = receipt((await params).id);
  if (!r) return { title: "Not found" };
  return { title: `${r.ticker ?? r.name} holdings proof`, description: headline(r) };
}

const STEPS = [
  ["Open any line", "Each address links to a public explorer. Nothing here needs our word for it."],
  ["Add them up", "The totals are the sum of every attributed address, listed with its evidence on the holder's page."],
  ["Compare with the report", "The reported figure links to where the issuer or Coingecko publishes it."],
];

export default async function ReceiptPage({ params }: Props) {
  const r = receipt((await params).id);
  if (!r) notFound();
  const url = `${SITE}/receipt/${r.id}`;
  const dated = r.old_as_of ?? (r.left_since ? r.sections[0].disclosed?.as_of : null);
  const chains = [...new Set(r.sections.map((s) => s.chain))];
  const why = holderCase(row(r.id)?.registry_id ?? r.id);
  const checks: LiveCheck[] = r.sections.flatMap((s) => (s.check ? [{ coin: s.coin, unit: s.unit, ...s.check, receipt: s.total }] : []));
  return (
    <section className="relative left-1/2 -mt-4 -ml-[50vw] w-screen overflow-hidden">
      <div className="pm-grid pointer-events-none absolute inset-0 opacity-50" aria-hidden="true" />
      <div className="relative mx-auto grid max-w-[1180px] gap-10 px-4 py-8 sm:px-6 lg:grid-cols-[minmax(0,1fr)_440px] lg:items-start lg:py-14">
        <div className="lg:order-1 lg:pt-6">
          <p className="flex items-center gap-2 text-[12px] tracking-[0.2em] text-muted-foreground">
            <span className="bg-accent px-1.5 font-semibold text-accent-foreground">PROOF</span>
            HOLDINGS PROOF, {chains.join(", ").toUpperCase()}
          </p>
          <h1 className="mt-5 font-sans text-[30px] leading-tight font-medium tracking-tight sm:text-[40px]">{r.name}</h1>
          <p className="mt-4 max-w-xl font-sans text-[16px] leading-relaxed text-muted-foreground">{headline(r)}</p>
          {r.coverage !== null ? (
            <p className={`mt-6 text-[56px] leading-none font-medium tabular-nums sm:text-[72px] ${r.verdict === "matches" ? "text-verified" : r.verdict === "above" ? "text-link" : "text-partial"}`}>
              {f.pct(r.coverage)}
              <span className="ml-3 align-middle font-sans text-[15px] tracking-normal text-muted-foreground">{dated ? `of what it reported on ${f.day(dated)}, found on-chain` : "of what it reports, found on-chain"}</span>
            </p>
          ) : null}
          {checks.length ? (
            <div className="mt-8 max-w-xl">
              <VerifyLive checks={checks} name={r.ticker ? `${r.ticker} · ${r.name}` : r.name} />
            </div>
          ) : null}
          <div className="mt-6">
            <ReceiptActions url={url} text={headline(r)} card={`/receipt/${r.id}/opengraph-image`} back={`/entity/${r.id}`} />
          </div>
          {why ? (
            <div className="mt-8 max-w-xl border-l-2 border-accent pl-4">
              <p className="text-[12px] tracking-[0.16em] text-muted-foreground">WHY THESE ADDRESSES</p>
              <p className="mt-2 font-sans text-[14px] leading-relaxed">{why.summary}</p>
              <Link href={`/entity/${r.id}#why`} className="mt-2 inline-block text-[13px] text-link underline-offset-2 hover:underline">
                {why.points.length === 1 ? "The check" : `The ${why.points.length} checks`} behind it, with transactions and filings &rarr;
              </Link>
            </div>
          ) : null}
          <ol className="mt-10 grid max-w-xl gap-4 sm:grid-cols-3 lg:grid-cols-1 xl:grid-cols-3">
            {STEPS.map(([t, d], i) => (
              <li key={t} className="border-t border-border pt-3">
                <div className="text-[12px] tracking-[0.16em] text-accent">0{i + 1}</div>
                <div className="mt-1 text-[13px] font-semibold">{t}</div>
                <p className="mt-1 font-sans text-[13px] leading-relaxed text-muted-foreground">{d}</p>
              </li>
            ))}
          </ol>
        </div>
        <div className="order-first mx-auto w-full max-w-[440px] lg:order-2">
          <ReceiptPaper r={r} />
        </div>
      </div>
    </section>
  );
}
