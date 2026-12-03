import Link from "next/link";
import { ProofMap } from "@/components/overview/proof-map";
import { CountUp } from "@/components/terminal/count-up";
import { Panel } from "@/components/terminal/panel";
import { CoverageBar, ExtLink, RISK_NOTE, Risk, SolChange } from "@/components/ui";
import { type Prices, simulate } from "@/lib/mnav";
import { flowsData, latestPurchases, liveFeed, mnavData, rows, solPrice, terminalStats } from "@/lib/data";
import { LiveTransfers } from "@/components/live/live-transfers";
import * as f from "@/lib/format";
import { CgCredit } from "@/components/cg";
import { proofMap } from "@/lib/proof-map";

const td = "px-3 py-1.5 whitespace-nowrap";
const tdNum = `${td} text-right tabular-nums`;

const STEPS = [
  { n: "01", title: "Disclosed", text: "Company filings through the CoinGecko API, fund holdings from each issuer." },
  { n: "02", title: "Attributed", text: "Custody wallets traced by an on-chain analyst, each with its evidence." },
  { n: "03", title: "Verified", text: "Wallets, stake accounts and LSTs read on Solana mainnet every day." },
];

export default function Overview() {
  const all = rows();
  const stats = terminalStats();
  const price = solPrice();
  const checked = all.filter((r) => r.disclosed && r.onchain_sol !== null).sort((a, b) => b.disclosed!.sol - a.disclosed!.sol);
  const companies = all
    .filter((r) => r.kind === "company" && r.disclosed)
    .sort((a, b) => b.disclosed!.sol - a.disclosed!.sol)
    .slice(0, 7);
  const buys = latestPurchases(6);
  const md = mnavData();
  const withMnav = (md?.companies ?? []).filter((c) => c.m_nav !== null);
  const px: Prices = Object.fromEntries(Object.entries(md?.prices ?? {}).map(([k, v]) => [k, v.usd]));
  const riskById = new Map((md?.companies ?? []).map((c) => [c.id, simulate(c, px, px, { shocks: {}, beta: 1 })]));
  const belowOne = withMnav.filter((c) => c.m_nav! < 1).length;
  const fl = flowsData();
  const feed = liveFeed();
  const map = proofMap();
  const recent = (feed?.events ?? []).map((t) => ({ id: t.id, time: t.time, type: t.type }));
  const move = fl?.funds
    .map((fund, i) => ({ fund, net: fl.totals["30"][i].in - fl.totals["30"][i].out }))
    .sort((a, b) => Math.abs(b.net) - Math.abs(a.net))[0];
  const findings = [
    { big: `${map.funds.verified} of ${map.funds.checked}`, cls: "text-positive", text: "ETFs and ETPs we trace hold 98% or more of what their issuer reports, at addresses we can show you.", href: "/etfs" },
    { big: `${belowOne} of ${withMnav.length}`, cls: "text-negative", text: "crypto treasury companies with an mNAV trade below the crypto they hold.", href: "/treasuries" },
    ...(move && Math.abs(move.net) >= 1
      ? [{ big: `${move.net < 0 ? "" : "+"}${f.sol(Math.abs(move.net))} SOL`, cls: move.net < 0 ? "text-negative" : "text-positive", text: `${move.net < 0 ? "left" : "went into"} ${move.fund.name} wallets in 30 days.`, href: "/flows" }]
      : []),
  ];

  return (
    <div className="space-y-3">
      <section className="relative left-1/2 -mt-4 -ml-[50vw] w-screen overflow-hidden border-b border-border">
        <div className="pm-grid pointer-events-none absolute inset-0 opacity-50" aria-hidden="true" />
        <div className="relative mx-auto grid max-w-[1480px] gap-10 px-4 py-10 sm:px-6 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] lg:items-center lg:py-14">
          <div>
            <p className="flex items-center gap-2 text-[11px] tracking-[0.2em] text-muted-foreground">
              <span className="live-dot size-1.5 bg-positive" aria-hidden="true" />
              LIVE ON BITCOIN, ETHEREUM, SOLANA AND MORE
            </p>
            <h1 className="mt-5">
              <span className="block text-[38px] leading-none font-medium tracking-tight tabular-nums sm:text-[56px] xl:text-[64px]">
                <CountUp to={map.usd} format="usd" ms={1800} />
              </span>
              <span className="mt-4 block font-sans text-[22px] leading-snug font-normal sm:text-[28px]">in crypto, proven on-chain.</span>
            </h1>
            <p className="mt-3 max-w-xl font-sans text-[15px] leading-relaxed text-muted-foreground">
              Held by {map.holders} funds, companies and governments at {(feed?.addresses ?? stats.wallets).toLocaleString("en-US")} addresses we traced. Read on every chain
              each day, checked against what they disclose, and watched live.
            </p>
            <ul className="mt-7 max-w-xl divide-y divide-border border-y border-border bg-background/60 backdrop-blur-[2px]">
              {findings.map((x) => (
                <li key={x.href}>
                  <Link href={x.href} className="group flex items-baseline gap-4 px-1 py-2.5 hover:bg-accent-soft">
                    <span className={`w-[150px] shrink-0 text-right text-[22px] leading-none tabular-nums ${x.cls}`}>{x.big}</span>
                    <span className="font-sans text-[14px] text-muted-foreground group-hover:text-foreground">{x.text}</span>
                    <span className="ml-auto pr-2 text-dim group-hover:text-accent">&rarr;</span>
                  </Link>
                </li>
              ))}
            </ul>
            <div className="mt-7 flex flex-wrap gap-3">
              <Link href="/etfs" className="flex h-10 items-center bg-accent px-5 text-[12px] font-semibold tracking-wider text-accent-foreground hover:brightness-110">
                SEE THE ETFs &rarr;
              </Link>
              <Link href="/treasuries" className="flex h-10 items-center border border-border-strong bg-background/60 px-5 text-[12px] tracking-wider hover:border-accent hover:text-accent">
                STRESS TEST TREASURIES
              </Link>
              <Link href="#live" className="flex h-10 items-center border border-border-strong bg-background/60 px-5 text-[12px] tracking-wider hover:border-accent hover:text-accent">
                LIVE TRANSFERS
              </Link>
            </div>
          </div>
          <ProofMap map={map} recent={recent} />
        </div>
      </section>

      {feed ? (
        <Panel id="live" code="LIVE" title="Latest transfers" meta={<>Prices: <CgCredit /></>} i={1}>
          <LiveTransfers initial={feed.events} entities={feed.entities} prices={feed.prices} addresses={feed.addresses} hot={feed.hot} />
        </Panel>
      ) : null}

      <div className="grid gap-3 lg:grid-cols-3">
        <Panel code="VER" title="Disclosed vs on-chain" meta={<Link href="/etfs#etf" className="hover:text-foreground">All funds &rarr;</Link>} i={1}>
          <table className="w-full text-[12px]">
            <tbody>
              {checked.map((r) => (
                <tr key={r.id} className="border-t border-border first:border-t-0 hover:bg-muted/60">
                  <td className={td}>
                    <Link href={`/entity/${r.id}`} className="font-semibold text-accent hover:underline">
                      {r.ticker}
                    </Link>
                    <span className="ml-1.5 text-[11px] text-muted-foreground">{f.shortName(r.name, "etf")}</span>
                  </td>
                  <td className={`${tdNum} text-muted-foreground`}>{f.sol(r.disclosed?.sol)}</td>
                  <td className={tdNum}>
                    <CoverageBar coverage={r.coverage} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </Panel>

        <Panel code="MNAV" title="Treasury companies" meta={<Link href="/treasuries" className="hover:text-foreground">Stress test &rarr;</Link>} i={2}>
          <Link href="/treasuries" className="block border-b border-border px-3 py-2 text-[12px] hover:bg-accent-soft">
            <span className="text-negative tabular-nums">{belowOne}</span>
            <span className="text-muted-foreground"> of {withMnav.length} crypto treasury companies trade below the crypto they hold (mNAV under 1). </span>
            <span className="text-accent">Open mNAV Lab</span>
          </Link>
          <table className="w-full text-[12px]">
            <thead>
              <tr className="text-[10px] tracking-[0.12em] text-muted-foreground">
                <th className={`${td} text-left font-medium`}>CO.</th>
                <th className={`${td} text-right font-medium`}>SOL</th>
                <th className={`${td} text-right font-medium`}>VS COST</th>
                <th className={`${td} text-right font-medium`}>mNAV</th>
                <th className={`${td} text-right font-medium`} title={RISK_NOTE}>
                  RISK
                </th>
              </tr>
            </thead>
            <tbody>
              {companies.map((r) => {
                const vs = r.avg_cost_usd && price ? price.usd / r.avg_cost_usd - 1 : null;
                return (
                  <tr key={r.id} className="border-t border-border hover:bg-muted/60">
                    <td className={td}>
                      <Link href={`/entity/${r.id}`} className="font-semibold text-accent hover:underline">
                        {r.ticker}
                      </Link>
                      <span className="ml-1.5 text-[11px] text-muted-foreground">{f.shortName(r.name)}</span>
                    </td>
                    <td className={tdNum}>{f.sol(r.disclosed?.sol)}</td>
                    <td className={`${tdNum} ${vs === null ? "" : vs >= 0 ? "text-positive" : "text-negative"}`}>{f.pct(vs, { signed: true, decimals: 0 })}</td>
                    <td className={`${tdNum} ${r.m_nav !== null && r.m_nav < 1 ? "text-negative" : ""}`}>{f.ratio(r.m_nav)}</td>
                    <td className={tdNum}>
                      <Risk score={riskById.get(r.id)?.risk ?? null} partial={!!riskById.get(r.id) && Object.values(riskById.get(r.id)!.riskParts).includes(null)} />
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </Panel>

        <Panel code="FILE" title="Latest filings" meta={<CgCredit />} i={3}>
          <ul>
            {buys.map((b, i) => (
              <li key={`${b.id}-${b.day}-${i}`} className="flex items-baseline justify-between gap-3 border-t border-border px-3 py-1.5 text-[12px] first:border-t-0 hover:bg-muted/60">
                <span className="min-w-0 truncate">
                  <span className="text-muted-foreground tabular-nums">{b.day.slice(5)}</span>{" "}
                  <Link href={`/entity/${b.id}`} className="font-semibold text-accent hover:underline">
                    {b.ticker}
                  </Link>{" "}
                  <span className="text-[11px] text-muted-foreground">{f.shortName(b.name)}</span>
                </span>
                <span className="flex items-baseline gap-3">
                  <SolChange n={b.holding_net_change} />
                  {b.source_url ? (
                    <ExtLink href={b.source_url} className="text-[10px]">
                      SRC
                    </ExtLink>
                  ) : null}
                </span>
              </li>
            ))}
          </ul>
        </Panel>
      </div>

      <section aria-label="How it works" className="grid border border-border bg-card sm:grid-cols-3">
        {STEPS.map((s, i) => (
          <div key={s.n} className={`px-4 py-4 ${i > 0 ? "border-t border-border sm:border-t-0 sm:border-l" : ""}`}>
            <p className="text-[11px] tracking-[0.2em] text-accent">
              {s.n} <span className="text-foreground">{s.title.toUpperCase()}</span>
            </p>
            <p className="mt-1.5 font-sans text-[13px] text-muted-foreground">{s.text}</p>
          </div>
        ))}
      </section>
    </div>
  );
}
