import Link from "next/link";
import { CgCredit } from "@/components/cg";
import { DailyFlows } from "@/components/live/daily-flows";
import { FundFlows } from "@/components/live/fund-flows";
import { LiveFeed } from "@/components/live/live-feed";
import { EtfReceipt } from "@/components/overview/etf-receipt";
import { ProofMap } from "@/components/overview/proof-map";
import { Panel } from "@/components/terminal/panel";
import { feedData } from "@/lib/feed-data";
import * as f from "@/lib/format";
import { dailyFlows, etfReceipt, fundFlows, headline, thisWeek } from "@/lib/home";
import { proofMap } from "@/lib/proof-map";

export default function Live() {
  const receipt = etfReceipt();
  const [figure, sentence] = headline(receipt);
  const top = receipt.lines[0];
  const week = thisWeek();
  const feed = feedData();
  const daily = dailyFlows(30);
  const funds = fundFlows();
  const map = proofMap();
  // the map marks each holder's latest move only, so send one per holder
  const latest = new Map<string, { id: string; time: number; type: "IN" | "OUT" }>();
  for (const e of feed?.events ?? []) {
    if ((e.type === "IN" || e.type === "OUT") && e.time > (latest.get(e.id)?.time ?? 0)) latest.set(e.id, { id: e.id, time: e.time, type: e.type });
  }
  const recent = [...latest.values()];
  // the feed's first screen and the last day for its net bars; the rest loads from /api/feed
  const since = feed ? Date.parse(feed.fetched_at) - 86_400_000 : 0;
  const first = feed?.events.filter((e, i) => i < 60 || e.time >= since) ?? [];

  return (
    <div className="space-y-16 pb-8">
      <section className="grid grid-cols-[minmax(0,1fr)] gap-10 pt-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,25rem)] lg:gap-16 lg:pt-10 xl:grid-cols-[minmax(0,1fr)_minmax(0,27rem)]">
        <div className="lg:pt-12">
          <p className="text-xs text-muted-foreground tabular-nums">
            Read on Solana at slot {receipt.slot?.toLocaleString("en-US") ?? "--"}, {f.stamp(receipt.at)}
          </p>
          <h1 className="mt-4 max-w-[17em] font-serif text-[34px] leading-[1.08] font-medium tracking-[-0.01em] text-balance sm:text-5xl xl:text-[3.5rem]">
            <span className="text-verified" data-num="verified">
              {figure}
            </span> {sentence}
          </h1>
          <p className="mt-5 max-w-xl text-base leading-relaxed text-muted-foreground">
            An on-chain analyst traced each fund&apos;s custody wallets and stake accounts. We read them on Solana every day and set the total against the holdings
            the issuer publishes.
          </p>
          {top ? (
            <div className="mt-8 flex flex-wrap items-center gap-x-5 gap-y-3">
              <Link
                href={`/receipt/${top.id}?verify=1`}
                className="inline-flex h-11 items-center bg-accent px-5 text-sm font-semibold text-accent-foreground transition-[filter] duration-150 hover:brightness-110"
              >
                Verify {top.ticker} live on Solana
              </Link>
              <span className="text-xs text-muted-foreground">Re-reads every address of the fund at the current slot.</span>
            </div>
          ) : null}
        </div>
        <div className="mx-auto w-full max-w-[27rem]">
          <EtfReceipt data={receipt} />
        </div>
      </section>

      {week.length ? (
        <section aria-labelledby="week">
          <div className="flex items-baseline justify-between gap-4 pb-2">
            <h2 id="week" className="text-base font-semibold">
              This week
            </h2>
            {week.some((w) => w.source) ? (
              <p className="text-xs text-muted-foreground">
                Company trades: <CgCredit />
              </p>
            ) : null}
          </div>
          <ol className="rule">
            {week.map((w, i) => (
              <li key={w.text} className="border-b border-border">
                <div className="flex items-baseline gap-4 py-3.5">
                  <span className="w-4 shrink-0 text-xs text-dim tabular-nums">{i + 1}</span>
                  <Link href={w.href} className="min-w-0 flex-1 font-serif text-lg leading-snug text-pretty hover:underline sm:text-xl">
                    {w.text}
                  </Link>
                  {w.source ? (
                    <a href={w.source} target="_blank" rel="noopener noreferrer" className="shrink-0 text-xs text-muted-foreground underline underline-offset-2 hover:text-accent">
                      Filing
                    </a>
                  ) : null}
                </div>
              </li>
            ))}
          </ol>
        </section>
      ) : null}

      {feed ? <LiveFeed initial={first} complete={first.length === feed.events.length} ctx={feed.ctx} prices={feed.prices} fetchedAt={feed.fetched_at} /> : null}

      {daily && funds ? (
        <section id="flows" aria-labelledby="flows-h" className="scroll-mt-20">
          <h2 id="flows-h" className="pb-2 text-base font-semibold">
            Fund flows on Solana
          </h2>
          <div className="rule pt-5">
            <DailyFlows days={daily.days} />
          </div>
          <h3 className="mt-12 pb-1 text-base font-semibold">Net flows by fund</h3>
          <FundFlows rows={funds.rows} fetchedAt={funds.fetched_at} />
        </section>
      ) : null}

      <Panel title="Everything we trace, by value found on-chain" meta={<Link href="/etfs" className="hover:text-foreground">All funds and companies</Link>}>
        <div className="pt-4">
          <ProofMap map={map} recent={recent} />
        </div>
      </Panel>
    </div>
  );
}
