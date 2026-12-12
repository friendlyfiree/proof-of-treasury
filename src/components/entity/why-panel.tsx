import Link from "next/link";
import { Panel } from "@/components/terminal/panel";
import { CoverageBadge } from "@/components/ui";
import type { CasePoint, DailyTest, HolderCase } from "@/lib/cases";
import * as f from "@/lib/format";
import { type LeftSince, type Status, leftSinceNote } from "@/lib/status";

/** Explorers a point may link to: these open a transaction or an account on its chain. */
const EXPLORER = /^https:\/\/(solscan\.io|mempool\.space|etherscan\.io|arbiscan\.io|hyperevmscan\.io|explorer\.avax\.network)\//;

type Chip = { label: string; url: string; chain: boolean };

/** The links of one point: its transaction or account, its document and any further links, each once. */
function chips(p: CasePoint): Chip[] {
  const all = [p.tx ? { label: "", url: p.tx } : null, p.source ?? null, ...(p.links ?? [])].filter(
    (l): l is { label: string; url: string } => !!l,
  );
  const seen = new Set<string>();
  return all.flatMap((l) => {
    if (seen.has(l.url)) return [];
    seen.add(l.url);
    const chain = EXPLORER.test(l.url);
    const kind = /\/tx\//.test(l.url) ? "tx" : /\/(account|address)\//.test(l.url) ? "account" : /\/validators\//.test(l.url) ? "validator" : "link";
    return [{ label: chain ? l.label || kind : l.label, url: l.url, chain }];
  });
}

/**
 * Why these addresses belong to the holder: the analyst's case in short, the checks behind it, each with its
 * transaction on the explorer and the filing or issuer page it matches, and how the attribution held up since.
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
  leftSince,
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
  /** what the addresses held on the figure's date, when the SOL short of it today left later */
  leftSince?: LeftSince | null;
  i?: number;
}) {
  const rows = c.points.map((p) => ({ text: p.text, links: chips(p) }));
  const onChain = rows.reduce((n, r) => n + r.links.filter((l) => l.chain).length, 0);
  const docs = rows.reduce((n, r) => n + r.links.filter((l) => !l.chain).length, 0);
  return (
    <Panel
      id="why"
      code="WHY"
      title="Why these addresses"
      meta={`Analyst research · ${rows.length} checks · ${onChain} on-chain · ${docs} ${docs === 1 ? "document" : "documents"}`}
      i={i}
    >
      <p className="mx-4 my-3 border-l-2 border-accent pl-3 font-sans text-[13px] leading-relaxed text-pretty">{c.summary}</p>
      <ol className="border-t border-border">
        {rows.map((r, k) => (
          <li
            key={k}
            className="grid grid-cols-[1.75rem_minmax(0,1fr)] gap-x-2 border-b border-border px-4 py-2.5 last:border-b-0 md:grid-cols-[1.75rem_minmax(0,1fr)_minmax(0,13rem)] md:gap-x-4"
          >
            <span className="pt-px font-mono text-[12px] text-accent tabular-nums">{String(k + 1).padStart(2, "0")}</span>
            <p className="min-w-0 font-sans text-[13px] leading-snug text-pretty break-words">{r.text}</p>
            {r.links.length ? (
              <p className="col-start-2 mt-1.5 flex flex-wrap gap-1.5 md:col-start-3 md:mt-0 md:content-start md:justify-end">
                {r.links.map((l) => (
                  <a
                    key={l.url}
                    href={l.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    title={l.url}
                    className={`inline-flex h-6 items-center gap-1 border px-2 font-mono text-[12px] leading-none whitespace-nowrap transition-colors ${
                      l.chain ? "border-accent/50 text-accent hover:bg-accent-soft" : "border-border-strong text-link hover:border-link"
                    }`}
                  >
                    <span className="sr-only">{l.chain ? "On-chain: " : "Document: "}</span>
                    {l.label}
                    <span aria-hidden>&#8599;</span>
                  </a>
                ))}
              </p>
            ) : null}
          </li>
        ))}
      </ol>
      <div className="border-t border-border px-4 py-2.5">
        <p className="text-[12px] uppercase tracking-[0.14em] text-muted-foreground">Re-tested every day</p>
        <ul className="mt-1.5 space-y-1.5 font-sans text-[13px]">
          <li className="flex flex-wrap items-center gap-x-2 gap-y-1">
            {note ? null : <CoverageBadge status={status} short unit={unit} oldAsOf={oldAsOf} leftSince={leftSince} />}
            <span className="text-muted-foreground">
              {note ??
                (leftSince
                  ? leftSinceNote(leftSince)
                  : status === "zero"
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
