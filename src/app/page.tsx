import Link from "next/link";
import { Logo } from "@/components/logo";
import { coinLogo, logoOf, rowLogo } from "@/lib/logos";
import { MapTabs } from "@/components/overview/map-tabs";
import { ProofMap } from "@/components/overview/proof-map";
import { GovernmentList, MethodBand, ProofBoard } from "@/components/overview/proof-board";
import { CountUp } from "@/components/terminal/count-up";
import { LiveTotal, PriceStamp } from "@/components/terminal/live-total";
import { Panel } from "@/components/terminal/panel";
import { ExtLink, SolChange } from "@/components/ui";
import { flowsData, latestPurchases, liveFeed, mnavData, onchainMeta, rows, solPrice, solShare, terminalStats, walletCredit } from "@/lib/data";
import { LiveTransfers } from "@/components/live/live-transfers";
import * as f from "@/lib/format";
import { CgText } from "@/components/cg";
import { OTHER_CHAINS, SOL_ONCHAIN, type SourceId, dataSource } from "@/lib/sources";
import { etfMap, proofMap } from "@/lib/proof-map";
import { flowCard } from "@/lib/flow-card";
import { FlowCardButton } from "@/components/flows/flow-card-button";
import { monitorRows } from "@/lib/etf-monitor";
import { feedData } from "@/lib/feed-data";
import { MIN_USD } from "@/lib/transfers";
import { CgChecks } from "@/components/treasury/cg-checks";
import { EntryCost } from "@/components/etf/entry-cost";
import { entryCostProps } from "@/components/etf/cost-props";
import { BlockTape } from "@/components/staking/block-tape";
import { TabbedPanel } from "@/components/terminal/tabbed-panel";
import { tapeValidators } from "@/lib/tape";

const td = "px-2 py-1.5 whitespace-nowrap first:pl-3 last:pr-3";
const tdNum = `${td} text-right tabular-nums`;

export default function Overview() {
  const all = rows();
  const stats = terminalStats();
  const price = solPrice();
  const companies = all
    .filter((r) => r.kind === "company" && r.disclosed)
    .sort((a, b) => b.disclosed!.sol - a.disclosed!.sol)
    .slice(0, 7);
  const buys = latestPurchases(12);
  const cost = entryCostProps();
  const md = mnavData();
  const withMnav = (md?.companies ?? []).filter((c) => c.m_nav !== null);
  const belowOne = withMnav.filter((c) => c.m_nav! < 1).length;
  const fl = flowsData();
  const feed = liveFeed();
  // laid out for the hero's map box, about as tall as the column beside it
  const map = proofMap(1.15);
  // the hero leads with Solana: SOL funds and companies only, the full map one tab away
  const solMap = proofMap(1.15, 0.004, true);
  // the hero opens on the SOL ETFs: every fund we trace, with its share price, and the flow card one click away
  const etfs = etfMap(1.15);
  const fc = flowCard();
  const millions = (n: number) => `${(n / 1e6).toFixed(1)}M`;
  // Coingecko's SOL logo, next to the SOL figures
  const sol = coinLogo("solana");
  // the finding under the total, with the slot the addresses were read at
  const slot = onchainMeta()?.slot ?? null;
  // the share of all circulating SOL, on the same SOL total the Solana map shows
  const share = solShare(solMap.amounts.solana ?? 0);
  const solFunds = solMap.list.filter((h) => h.kind === "etf").length;
  const solCompanies = solMap.list.filter((h) => h.kind === "treasury_company").length;
  // the live feed's first render: the newest moves on Solana and on the other chains, $1,000 or more
  const fd = feedData();
  const big = (fd?.events ?? []).filter((e) => (e.usd ?? MIN_USD) >= MIN_USD);
  const others = big.filter((e) => e.chain !== "solana");
  const latest = others.filter((e, i) => i >= 24 && others.findIndex((x) => x.id === e.id) === i);
  const initial = [...big.filter((e) => e.chain === "solana").slice(0, 36), ...others.slice(0, 24), ...latest];
  const recent = (feed?.events ?? []).map((t) => ({ id: t.id, time: t.time, type: t.type }));
  const move = fl?.funds
    .map((fund, i) => ({ fund, net: fl.totals["30"][i].in - fl.totals["30"][i].out }))
    .sort((a, b) => Math.abs(b.net) - Math.abs(a.net))[0];
  const week = fc?.total["7d"];
  const findings = [
    ...(fc && week && week.moves
      ? [{ big: `${Math.round(week.net) > 0 ? "+" : ""}${f.sol(Math.round(week.net))} SOL`, source: ["rpc-signatures", "rpc-transaction", "registry", "cg-market-chart"] as SourceId[], cls: week.net < 0 ? "text-negative" : "text-positive", text: `net ${week.net < 0 ? "out of" : "into"} ${fc.funds.length} SOL ETFs in 7 days, read on Solana. Open the flow card.`, href: "/flows/7d" }]
      : [{ big: `${millions(etfs.found)} vs ${millions(etfs.reported)}`, source: [...SOL_ONCHAIN, "issuer"] as SourceId[], cls: "text-positive", text: `SOL at Solana addresses we can show you, against what ${etfs.holders} SOL ETFs report.`, href: "/etfs" }]),
    { big: `${belowOne} of ${withMnav.length}`, source: ["cg-treasury-entity", "cg-simple-price"] as SourceId[], cls: "text-negative", text: "crypto treasury companies with an mNAV trade below the crypto they hold.", href: "/treasuries" },
    ...(move && Math.abs(move.net) >= 1
      ? [{ big: `${move.net < 0 ? "" : "+"}${f.sol(Math.abs(move.net))} SOL`, source: ["rpc-signatures", "rpc-transaction", "registry"] as SourceId[], cls: move.net < 0 ? "text-negative" : "text-positive", text: `${move.net < 0 ? "left" : "went into"} ${move.fund.name} wallets in 30 days.`, href: "/staking#flow" }]
      : []),
  ];

  return (
    <div className="space-y-3">
      <section className="relative left-1/2 -mt-4 -ml-[50vw] w-screen overflow-hidden border-b border-border">
        <div className="pm-grid pointer-events-none absolute inset-0 opacity-50" aria-hidden="true" />
        <div className="relative mx-auto grid max-w-[1480px] grid-cols-[minmax(0,1fr)] gap-10 px-4 pt-8 pb-6 sm:px-6 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] lg:pt-10">
          <div className="@container">
            <p className="flex items-center gap-2 text-[12px] tracking-[0.2em] text-muted-foreground">
              <span className="live-dot size-1.5 bg-positive" aria-hidden="true" />
              LIVE ON SOLANA, BITCOIN, ETHEREUM AND MORE
            </p>
            {/* the total below is valued at Coingecko prices: its credit sits right above it */}
            <CgText className="mt-1 inline-block text-[12px] text-dim" />
            <h1 className="mt-3" data-source={dataSource(SOL_ONCHAIN, OTHER_CHAINS, "cg-simple-price", "registry")} data-source-at="above">
              <span className="block text-[clamp(32px,11.5cqw,64px)] leading-none font-medium tracking-tight tabular-nums">
                <LiveTotal amounts={map.amounts} prices={map.prices} />
              </span>
              <span className="mt-3 block font-sans text-[22px] leading-snug font-normal sm:text-[28px]">in crypto, traced on-chain.</span>
            </h1>
            {slot ? (
              <p data-source={dataSource(SOL_ONCHAIN, "issuer")} className="mt-4 max-w-xl font-sans text-[18px] leading-snug sm:text-[20px]">
                <Logo src={sol} name="Solana" size={20} className="mr-2 -mt-1" />
                <span className="text-positive tabular-nums">
                  {millions(etfs.found)} SOL
                </span>{" "}
                at the addresses of {etfs.holders} SOL ETFs, against the {millions(etfs.reported)} they report, read at Solana slot <span className="tabular-nums">{f.num(slot)}</span>.
              </p>
            ) : null}
            {/* the count and the companies, one click from the first screen: plain links, nothing is read until one is pressed */}
            <p className="mt-4 flex flex-wrap items-center gap-2 text-[12px] font-semibold tracking-wider">
              <Link href="/etfs?verify=1#mon" prefetch={false} className="flex h-8 items-center border border-accent bg-accent px-3 text-accent-foreground hover:brightness-110">
                &#9654; VERIFY {etfs.holders} SOL ETFS NOW
              </Link>
              {md ? (
                <Link href="/treasuries" data-source={dataSource("cg-treasury-coin")} className="flex h-8 items-center border border-border-strong bg-panel-head px-3 text-foreground hover:border-accent hover:text-accent">
                  {md.companies.length} TREASURY COMPANIES &rarr;
                </Link>
              ) : null}
            </p>
            <p className="mt-3 max-w-xl font-sans text-[15px] leading-relaxed text-muted-foreground">
              Held by {map.holders} funds, treasury companies and governments at {(feed?.addresses ?? stats.wallets).toLocaleString("en-US")} addresses we traced. Read on every chain
              each day, checked against what they disclose, and watched live. <PriceStamp at={md?.fetched_at ?? price?.at ?? null} />
            </p>
            {fd ? (
              <Panel id="live" code="LIVE" title="Live transfers" meta="Valued at the hour of each transfer" credit={fd.ctx.indexed?.length ? ["cg", "gt"] : "cg"} source={["rpc-signatures", "rpc-transaction", "cg-wallet-transfers", "evm-transfers", "esplora", "cg-market-chart", "registry"]} className="mt-5" i={1}>
                <LiveTransfers initial={initial} ctx={fd.ctx} prices={fd.prices} addresses={feed?.addresses ?? stats.wallets} hot={feed?.hot ?? 0} />
              </Panel>
            ) : null}
          </div>
          <MapTabs
            tabs={[
              {
                key: "etfs",
                label: "SOL ETFs",
                summary: (
                  <>
                    <Logo src={sol} name="Solana" size={14} className="mr-1.5 -mt-0.5" />
                    <span className="text-foreground tabular-nums">{f.sol(etfs.found)} SOL</span> found, against the {f.sol(etfs.reported)} SOL that {etfs.holders} SOL ETFs report
                  </>
                ),
                body: (
                  <>
                    {fc ? (
                      <div className="mb-3">
                        <FlowCardButton data={fc} />
                      </div>
                    ) : null}
                    <ProofMap map={etfs} recent={recent} solana etf fill />
                  </>
                ),
              },
              {
                key: "solana",
                label: "Solana",
                summary: (
                  <>
                    <Logo src={sol} name="Solana" size={14} className="mr-1.5 -mt-0.5" />
                    <span className="text-foreground tabular-nums">{f.sol(solMap.amounts.solana ?? 0)} SOL</span> ({f.usd(solMap.usd)}) found on Solana, held by {solFunds} ETFs and {solCompanies} companies
                  </>
                ),
                body: <ProofMap map={solMap} recent={recent} solana fill />,
              },
              {
                key: "all",
                label: "All chains",
                summary: (
                  <>
                    <span className="text-foreground tabular-nums">{f.usd(map.usd)}</span> held by {map.holders} funds, companies and governments on every chain we read
                  </>
                ),
                body: <ProofMap map={map} recent={recent} pulse={false} fill />,
              },
            ]}
          />
        </div>
        <ul className="relative mx-auto grid max-w-[1480px] divide-y divide-border border-y border-border bg-background/60 px-4 backdrop-blur-[2px] sm:px-6 lg:grid-cols-3 lg:divide-x lg:divide-y-0">
          {findings.map((x) => (
            <li key={x.href}>
              <Link href={x.href} data-source={dataSource(x.source)} className="group flex items-baseline gap-4 px-1 py-2.5 hover:bg-accent-soft lg:px-4">
                <span className={`shrink-0 text-[22px] leading-none tabular-nums ${x.cls}`}>{x.big}</span>
                <span className="font-sans text-[14px] text-muted-foreground group-hover:text-foreground">{x.text}</span>
                <span className="ml-auto pr-2 text-dim group-hover:text-accent">&rarr;</span>
              </Link>
            </li>
          ))}
        </ul>
        <div className="relative mx-auto mb-6 flex max-w-[1480px] flex-wrap items-baseline justify-between gap-x-6 gap-y-1 px-4 pt-1.5 text-[12px] text-dim sm:px-6">
          {share ? (
            <p data-source={dataSource("cg-coins-markets", "cg-treasury-coin", "issuer", SOL_ONCHAIN)} className="font-sans text-[13px] text-muted-foreground">
              Companies hold <span className="text-foreground tabular-nums">{f.pct(share.companies, { decimals: 2 })}</span> of circulating SOL (Coingecko). With the ETFs,{" "}
              <span className="text-foreground tabular-nums">{f.pct(share.withEtfs, { decimals: 2 })}</span>. Visible on-chain:{" "}
              <span className="text-foreground tabular-nums">{f.pct(share.onchain, { decimals: 2 })}</span>.{" "}
              <span className="text-dim">
                Of {f.sol(share.circulating)} SOL circulating, {f.day(share.at)}.
              </span>
            </p>
          ) : null}
          <p className="ml-auto">
            {share ? "Supply and mNAV" : "mNAV"}: <CgText />
          </p>
        </div>
      </section>

      <MethodBand map={map} addresses={feed?.addresses ?? stats.wallets} />


      <div className="grid gap-3 lg:grid-cols-3">
        <div className="min-w-0 lg:col-span-2">
          <Panel code="PROOF" title="Proof leaderboard" meta={<Link href="/etfs" className="hover:text-foreground">All ETFs &rarr;</Link>} credit={walletCredit()} source={[...SOL_ONCHAIN, "issuer", "cg-treasury-coin"]} i={1}>
            <ProofBoard list={map.list} verify={monitorRows()} />
          </Panel>
        </div>

        <Panel code="MNAV" title="Treasury companies" meta={<Link href="/treasuries#cush" className="hover:text-foreground">Cushion &rarr;</Link>} credit="cg" source={["cg-treasury-entity", "cg-treasury-coin", "cg-transactions", "cg-simple-price"]} i={2}>
          <Link href="/treasuries" className="block border-b border-border px-3 py-2 text-[12px] hover:bg-accent-soft">
            <span className="text-negative tabular-nums">{belowOne}</span>
            <span className="text-muted-foreground"> of {withMnav.length} crypto treasury companies trade below the crypto they hold (mNAV under 1). </span>
            <span className="text-accent">Open mNAV Lab</span>
          </Link>
          <div className="overflow-x-auto">
          <table className="w-full text-[12px]">
            <thead>
              <tr className="text-[12px] tracking-[0.06em] text-muted-foreground">
                <th className={`${td} text-left font-medium`}>CO.</th>
                <th className={`${td} text-right font-medium`}>SOL</th>
                <th className={`${td} text-right font-medium`} title="The newest purchase or sale on Coingecko's record: the reported SOL is as old as this. Amber once it is over a quarter old.">
                  AS OF
                </th>
                <th className={`${td} text-right font-medium`}>VS COST</th>
                <th className={`${td} text-right font-medium`}>mNAV</th>
              </tr>
            </thead>
            <tbody>
              {companies.map((r) => {
                const vs = r.avg_cost_usd && price ? price.usd / r.avg_cost_usd - 1 : null;
                return (
                  <tr key={r.id} className="border-t border-border hover:bg-muted/60">
                    <td className={td}>
                      <Logo src={rowLogo(r)} name={r.name} size={14} className="mr-1.5 -mt-0.5" />
                      <Link href={`/entity/${r.id}`} className="font-semibold text-accent hover:underline">
                        {r.ticker}
                      </Link>
                      <span className="ml-1.5 hidden max-w-[16ch] truncate align-bottom text-[12px] text-muted-foreground 2xl:inline-block" title={r.name}>{f.shortName(r.name)}</span>
                    </td>
                    <td className={tdNum}>{f.sol(r.disclosed?.sol)}</td>
                    <td className={`${tdNum} ${r.old ? "text-accent" : "text-muted-foreground"}`} title={r.disclosed?.as_of ? f.day(r.disclosed.as_of) : undefined}>
                      {r.disclosed?.as_of ? f.day(r.disclosed.as_of).replace(/^\d+ /, "") : "--"}
                    </td>
                    <td className={`${tdNum} ${vs === null ? "" : vs >= 0 ? "text-positive" : "text-negative"}`}>{f.pct(vs, { signed: true, decimals: 0 })}</td>
                    <td className={`${tdNum} ${r.m_nav !== null && r.m_nav < 1 ? "text-negative" : ""}`}>{f.ratio(r.m_nav)}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          </div>
        </Panel>
      </div>

      {/* the ETF tab's finding: what the funds paid for their SOL, against the live price; filings and governments beside it */}
      <div className="grid gap-3 lg:grid-cols-3">
        {cost ? (
          <Panel
            code="COST"
            title="ETF entry prices"
            meta={
              <Link href="/etfs#cost" className="hover:text-foreground">
                By fund and month &rarr;
              </Link>
            }
            credit="cg"
            source={["cg-market-chart", "rpc-history", "rpc-signatures", "rpc-transaction", "cg-simple-price"]}
            className="lg:col-span-2"
            bodyClassName="flex flex-col"
            i={3}
          >
            <EntryCost {...cost} compact />
          </Panel>
        ) : null}
        <TabbedPanel
          label="Filings and governments"
          className={cost ? "" : "lg:col-span-3"}
          i={4}
          tabs={[
            {
              id: "file",
              code: "FILE",
              label: "Filings",
              title: "Latest filings",
              meta: "Company filings, newest first",
              credit: "cg",
              source: ["cg-transactions", "cg-market-chart"],
              body: (
                <>
                  {/* six on phones, where the panel stands alone; beside the chart, as many as its height takes */}
                  <ul className="max-lg:[&>li:nth-child(n+7)]:hidden">
                    {buys.map((b, i) => (
                      <li key={`${b.id}-${b.day}-${i}`} className="flex items-baseline justify-between gap-3 border-t border-border px-3 py-1.5 text-[12px] first:border-t-0 hover:bg-muted/60">
                        <span className="min-w-0 truncate">
                          <span className="text-muted-foreground tabular-nums">{b.day.slice(5)}</span>{" "}
                          <Logo src={logoOf({ id: b.id, name: b.name, kind: "treasury_company" })} name={b.name} size={14} className="mx-1 -mt-0.5" />
                          <Link href={`/entity/${b.id}`} className="font-semibold text-accent hover:underline">
                            {b.ticker}
                          </Link>{" "}
                          <span className="text-[12px] text-muted-foreground">{f.shortName(b.name)}</span>
                        </span>
                        <span className="flex items-baseline gap-3">
                          <SolChange n={b.holding_net_change} />
                          {b.source_url ? (
                            <ExtLink href={b.source_url} className="text-[12px]">
                              SRC
                            </ExtLink>
                          ) : null}
                        </span>
                      </li>
                    ))}
                  </ul>
                  <CgChecks />
                </>
              ),
            },
            {
              id: "gov",
              code: "GOV",
              label: "Governments",
              title: "Governments",
              meta: (
                <Link href="/treasuries#chains-governments" className="hover:text-foreground">
                  Government holdings &rarr;
                </Link>
              ),
              credit: "cg",
              source: ["cg-treasury-entity", ...OTHER_CHAINS, "cg-simple-price"],
              body: <GovernmentList list={map.list} />,
            },
          ]}
        />
      </div>

      {/* the staking tab's live part: blocks the funds' validators make, slot by slot */}
      <Panel
        id="blk"
        code="BLK"
        title="Blocks made by the funds' validators"
        meta={
          <Link href="/staking" className="hover:text-foreground">
            Validators and flows &rarr;
          </Link>
        }
        source={["rpc-leaders", "rpc-blocks", "rpc-block-production", "rpc-epoch", "ws-slot"]}
        className="relative z-10"
        i={5}
      >
        <BlockTape validators={tapeValidators()} />
        <p className="border-t border-border px-3 py-1.5 font-sans text-[12px] text-dim">
          Each cell is a leader window of four slots. Amber: a validator the funds stake with, one mark per slot under it, red if skipped. Gray: any other validator.
        </p>
      </Panel>
    </div>
  );
}
