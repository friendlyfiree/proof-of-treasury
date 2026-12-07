import Link from "next/link";
import { Panel } from "@/components/terminal/panel";
import { CoverageBadge, ExtLink } from "@/components/ui";
import type { DailyTest, HolderCase } from "@/lib/cases";
import * as f from "@/lib/format";
import type { Status } from "@/lib/status";

/** What a link in a point opens: a transaction or an account on its explorer. */
function linkLabel(url: string): string {
  if (/\/tx\//.test(url)) return "tx";
  if (/\/(account|address)\//.test(url)) return "account";
  return "link";
}

/**
 * Why these addresses belong to the holder: the analyst's case in short, the checks behind it with links
 * to the chain and the filings, and how the attribution held up against the disclosed figure since.
 */
export function WhyPanel({
  id,
  c,
  status,
  coverage,
  asOf,
  test,
  verify,
  note,
  unit,
  oldAsOf,
  i = 0,
}: {
  id: string;
  c: HolderCase;
  status: Status;
  coverage: number | null;
  asOf: string | null;
  test: DailyTest | null;
  verify: boolean;
  /** replaces the coverage sentence, for holders whose figure is not meant to match these addresses */
  note?: string;
  /** the coin, for a reported zero */
  unit?: string;
  /** the date of a disclosed figure more than a quarter old */
  oldAsOf?: string | null;
  i?: number;
}) {
  return (
    <Panel
      id="why"
      code="WHY"
      title="Why these addresses"
      meta="Analyst research"
      i={i}
    >
      <p className="px-4 py-3 font-sans text-[13px] leading-relaxed text-pretty">{c.summary}</p>
      <ol className="divide-y divide-border border-t border-border">
        {c.points.map((p, k) => (
          <li key={k} className="flex gap-3 px-4 py-2">
            <span className="pt-px text-[12px] text-accent tabular-nums">{String(k + 1).padStart(2, "0")}</span>
            <p className="min-w-0 flex-1 font-sans text-[13px] leading-snug text-pretty break-words">
              {p.text}
              {p.tx ? (
                <>
                  {" "}
                  <ExtLink href={p.tx} className="whitespace-nowrap font-mono text-[12px]">
                    {linkLabel(p.tx)} &#8599;
                  </ExtLink>
                </>
              ) : null}
              {p.source ? (
                <>
                  {" "}
                  <ExtLink href={p.source.url} className="whitespace-nowrap font-mono text-[12px]">
                    {p.source.label} &#8599;
                  </ExtLink>
                </>
              ) : null}
            </p>
          </li>
        ))}
      </ol>
      <div className="border-t border-border px-4 py-2.5">
        <p className="text-[12px] uppercase tracking-[0.14em] text-muted-foreground">Re-tested every day</p>
        <ul className="mt-1.5 space-y-1.5 font-sans text-[13px]">
          <li className="flex flex-wrap items-center gap-x-2 gap-y-1">
            {note ? null : <CoverageBadge status={status} short unit={unit} oldAsOf={oldAsOf} />}
            <span className="text-muted-foreground">
              {note ??
                (status === "zero"
                  ? `The latest disclosed figure${asOf ? `, for ${f.day(asOf)},` : ""} is 0${unit ? ` ${unit}` : ""}.`
                  : coverage === null
                  ? "No disclosed figure to compare with."
                  : asOf
                    ? `${f.pct(coverage)} of the figure disclosed for ${f.day(asOf)} is at these addresses today.`
                    : `${f.pct(coverage)} of the disclosed holdings, by value, is at these addresses today.`)}
            </span>
          </li>
          {test ? (
            <li className="text-muted-foreground">
              <span className="font-mono text-foreground tabular-nums">
                {test.matched} of {test.days}
              </span>{" "}
              daily reads since {f.day(test.since)} within 98% to 102% of the issuer&apos;s latest figure.
            </li>
          ) : null}
          {verify ? (
            <li>
              <Link href={`/receipt/${id}?verify=1`} className="text-link underline-offset-2 hover:underline">
                Re-read these addresses from your browser &rarr;
              </Link>
            </li>
          ) : null}
        </ul>
      </div>
    </Panel>
  );
}
