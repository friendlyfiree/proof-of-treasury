import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ReceiptActions } from "@/components/receipt/receipt-actions";
import { ReceiptPaper } from "@/components/receipt/receipt-paper";
import { type LiveCheck, VerifyLive } from "@/components/receipt/verify-live";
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
  if (r.verdict === "custody") return `${who}: ${f.usd(r.usd)} in crypto held at ${r.addresses.toLocaleString("en-US")} addresses we traced.`;
  if (r.sections.length === 1 && s.disclosed && r.coverage !== null)
    return `${who}: ${f.sol(s.total)} ${s.unit} found on ${s.chain}, ${f.pct(r.coverage)} of the ${f.sol(s.disclosed.amount)} ${s.unit} it reports.${r.verdict === "partial" ? " The rest is not yet attributed." : ""}`;
  if (r.coverage !== null) return `${who}: ${f.usd(r.usd)} found on-chain, ${f.pct(r.coverage)} of what it reports.`;
  return `${who}: ${f.usd(r.usd)} found on-chain at ${r.addresses.toLocaleString("en-US")} addresses we traced.`;
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const r = receipt((await params).id);
  if (!r) return { title: "Not found" };
  return { title: `${r.ticker ?? r.name} proof receipt`, description: headline(r) };
}

const STEPS = [
  ["Open any line", "Each address links to a public explorer. Nothing here needs our word for it."],
  ["Add them up", "The totals are the sum of every attributed address, listed with its evidence on the holder's page."],
  ["Compare with the report", "The reported figure links to where the issuer or CoinGecko publishes it."],
];

export default async function ReceiptPage({ params }: Props) {
  const r = receipt((await params).id);
  if (!r) notFound();
  const url = `${SITE}/receipt/${r.id}`;
  const chains = [...new Set(r.sections.map((s) => s.chain))];
  const tone = r.verdict === "verified" ? "text-verified" : r.verdict === "above" ? "text-link" : "text-partial";
  // a fund holding several coins is measured by value across all of them
  const multi = r.sections.length > 1;
  const units = r.sections.map((x) => x.unit).join(", ").replace(/, ([^,]+)$/, " and $1");
  const checks: LiveCheck[] = r.sections.flatMap((s) => (s.check ? [{ coin: s.coin, unit: s.unit, ...s.check, receipt: s.total }] : []));
  return (
    <section className="relative left-1/2 -mt-4 -ml-[50vw] w-screen overflow-hidden">
      <div className="pm-grid pointer-events-none absolute inset-0 opacity-50" aria-hidden="true" />
      <div className="relative mx-auto grid max-w-[1180px] gap-10 px-4 py-8 sm:px-6 lg:grid-cols-[minmax(0,1fr)_440px] lg:items-start lg:py-14">
        <div className="lg:order-1 lg:pt-6">
          <nav className="flex items-center gap-2 text-xs text-muted-foreground">
            <Link href={`/entity/${r.id}`} className="hover:text-foreground">
              &larr; {r.ticker ?? f.shortName(r.name)}
            </Link>
            <span aria-hidden="true">·</span>
            <span>Proof receipt, {chains.map((c) => c[0].toUpperCase() + c.slice(1)).join(", ")}</span>
          </nav>
          <h1 className="mt-5 font-serif text-[30px] leading-[1.1] font-medium text-balance sm:text-[2.5rem]">
            {r.coverage !== null ? (
              <>
                <span className={tone} data-num={`${multi ? "all" : "cov"}:${r.id}`}>
                  {f.pct(r.coverage)}
                </span>{" "}
                of what {r.ticker ?? r.name} reports{multi ? ` in ${units}, by value,` : ""} found at addresses anyone can check.
              </>
            ) : (
              r.name
            )}
          </h1>
          <p className="mt-5 max-w-xl text-base leading-relaxed text-muted-foreground">{headline(r)}</p>
          {checks.length ? (
            <div className="mt-8 max-w-xl">
              <VerifyLive checks={checks} />
            </div>
          ) : null}
          <div className="mt-6">
            <ReceiptActions url={url} text={headline(r)} card={`/receipt/${r.id}/opengraph-image`} back={`/entity/${r.id}`} />
          </div>
          <ol className="mt-10 grid max-w-xl gap-4 sm:grid-cols-3 lg:grid-cols-1 xl:grid-cols-3">
            {STEPS.map(([t, d], i) => (
              <li key={t} className="border-t border-border pt-3">
                <div className="text-xs text-dim tabular-nums">{i + 1}</div>
                <div className="mt-1 text-sm font-semibold">{t}</div>
                <p className="mt-1 font-sans text-sm leading-relaxed text-muted-foreground">{d}</p>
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
