import type { Metadata } from "next";
import { Logo } from "@/components/logo";
import { coinLogo, rowLogo } from "@/lib/logos";
import Link from "next/link";
import { chainHolders, chainTab } from "@/components/chain/chain-holdings";
import { LivePrice } from "@/components/terminal/live-total";
import { CountUp } from "@/components/terminal/count-up";
import { Kpi, Panel } from "@/components/terminal/panel";
import { TabbedPanel } from "@/components/terminal/tabbed-panel";
import { CoverageBadge, CoverageBar, ExtLink, Sol, VerifyLink } from "@/components/ui";
import { receiptIds } from "@/lib/receipt";
import { market } from "@/lib/market";
import { MarketTable } from "@/components/etf/market-table";
import { DisclosureAge } from "@/components/terminal/disclosure-age";
import { EntryCost } from "@/components/etf/entry-cost";
import { fundChips } from "@/lib/fund-lots";
import { entryCostProps } from "@/components/etf/cost-props";
import { EtfMonitor, LiveOnchain, LiveOnchainNote } from "@/components/etf/etf-monitor";
import { monitorRows } from "@/lib/etf-monitor";
import { atLeast, leftSinceNote } from "@/lib/status";
import { FlowCheck, type FlowCheckFile } from "@/components/etf/flow-check";
import { type Row, etfNews, etfStaking, insights, read, rows, solPrice, terminalStats, walletCredit } from "@/lib/data";
import { NewsPanel } from "@/components/entity/news-panel";
import { SOL_ONCHAIN, type SourceId } from "@/lib/sources";
import * as f from "@/lib/format";
import { livePrices } from "@/lib/server/env";

const th = "h-7 px-2 text-left text-[12px] font-medium uppercase tracking-[0.12em] text-muted-foreground whitespace-nowrap";
const thNum = `${th} text-right`;
const td = "px-2 py-1.5 align-middle whitespace-nowrap";
const tdNum = `${td} text-right tabular-nums`;
const tr = "border-t border-border transition-colors hover:bg-muted/60";

function Name({ r }: { r: Row }) {
  return (
    <td className={td}>
      <Link href={`/entity/${r.id}`} className="group flex items-center gap-2.5">
        <Logo src={rowLogo(r)} name={r.name} size={16} />
        <span className="w-12 shrink-0 font-semibold text-accent">{r.ticker ?? "--"}</span>
        <span className="max-w-[110px] truncate text-foreground group-hover:underline min-[1400px]:max-w-[140px]" title={r.name}>{r.name}</span>
      </Link>
    </td>
  );
}

function AsOf({ r, builtAt }: { r: Row; builtAt: number }) {
  if (!r.disclosed) return <td className={`${td} text-dim`}>--</td>;
  const d = f.day(r.disclosed.as_of).replace(/ \d{4}$/, "").toUpperCase();
  return (
    <td className={`${td} text-muted-foreground`}>
      {r.disclosed.source_url ? <ExtLink href={r.disclosed.source_url}>{d}</ExtLink> : d}
      <DisclosureAge asOf={r.disclosed.as_of} builtAt={builtAt} />
    </td>
  );
}

/** What the coverage compares: the chain on the disclosure's own date when a snapshot of it exists. */
const comparedWith = (r: Row) =>
  r.left_since
    ? leftSinceNote(r.left_since)
    : r.compared_on && r.compared_sol !== null
      ? `Against ${f.sol(r.compared_sol)} SOL on-chain on ${f.day(r.compared_on)}, the first snapshot after the disclosure`
      : undefined;

export const metadata: Metadata = {
  title: "ETFs",
  description: "Every SOL ETF and ETP: the SOL the issuer reports next to the SOL we can see in its wallets and stake accounts on Solana.",
};

export default function Etfs() {
  const builtAt = Date.now();
  const all = rows().filter((r) => r.kind === "etf");
  const etfs = all.filter((r) => r.kind === "etf").sort((a, b) => (b.disclosed?.sol ?? b.onchain_sol ?? 0) - (a.disclosed?.sol ?? a.onchain_sol ?? 0));
  const price = solPrice();
  const cost = entryCostProps();
  const stats = terminalStats();
  // the last completed epoch's staking income; the epoch now is the one after it
  const staking = etfStaking();
  const ins = insights();
  // every holder, the list scrolls in its tab; the validators with the most fund stake, the rest on the staking page
  const custody = [...ins.custody].sort((a, b) => b.onchain_sol - a.onchain_sol);
  // each holder's logo, found through its page's row
  const rowOf = new Map<string, Row>(rows().flatMap((r): [string, Row][] => (r.registry_id ? [[r.id, r], [r.registry_id, r]] : [[r.id, r]])));
  const vals = [...ins.validators].sort((a, b) => b.tracked_sol - a.tracked_sol).slice(0, 12);
  const proof = new Set(receiptIds());
  const chains = chainTab("etf");
  const mkt = market();
  const flowCheck = read<FlowCheckFile>("derived/flow-check.json");

  const disclosedTotal = all.reduce((a, r) => a + (r.disclosed?.sol ?? 0), 0);
  const onchainTotal = all.reduce((a, r) => a + (r.onchain_sol ?? 0), 0);
  const withBoth = all.filter((r) => r.disclosed && r.onchain_sol !== null);
  // funds under 98%, each with the reason shown under the table
  const short = etfs.filter((r) => r.disclosed && r.onchain_sol !== null && !atLeast(r.coverage));
  const found = withBoth.filter((r) => atLeast(r.coverage)).length;

  return (
    <div className="grid grid-cols-1 gap-3 xl:grid-cols-12">
      <h1 className="sr-only">SOL ETFs: the SOL each issuer reports next to the SOL its wallets and stake accounts hold on Solana</h1>
      {/* the monitor sits on the right of the first row and the entry prices on its left; on phones the monitor comes first */}
      <Panel
        code="MON"
        title="SOL ETF monitor"
        meta="Issuer figures vs SOL on Solana"
        credit={walletCredit()}
        className={cost ? "xl:col-span-5 xl:col-start-8 xl:row-start-1" : "xl:col-span-12"}
        bodyClassName="flex flex-col"
        i={0}
      >
        {/* four across, or two by two where the monitor column is narrow */}
        <div className="grid grid-cols-2 gap-px bg-border sm:max-xl:grid-cols-4 min-[1400px]:grid-cols-4 [&>*]:bg-card">
          <Kpi label="SOL disclosed" source={["issuer"]} value={<span className="inline-flex items-center gap-1.5"><Logo src={coinLogo("solana")} name="Solana" size={16} /><CountUp to={disclosedTotal} format="sol" /></span>} note={`${all.filter((r) => r.disclosed).length} funds report it`} />
          <Kpi label="On-chain" source={[...SOL_ONCHAIN, "rpc-live"]} value={<span className="inline-flex items-center gap-1.5"><Logo src={coinLogo("solana")} name="Solana" size={16} /><LiveOnchain daily={onchainTotal} /></span>} note={<LiveOnchainNote daily={`${stats.wallets} wallets`} />} />
          <Kpi
            label="Funds at 98%+"
            source={[...SOL_ONCHAIN, "issuer"]}
            tone="text-positive"
            value={
              <>
                {found}
                <span className="text-dim"> / {withBoth.length}</span>
              </>
            }
            note="of disclosed SOL on-chain"
          />
          <Kpi label="SOL / USD" source={["cg-simple-price"]} value={price ? <span className="flex items-baseline gap-2 [&>span:last-child]:text-[12px]"><LivePrice coin="solana" usd={price.usd} /></span> : "--"} note={livePrices() || !price ? "Live" : `${f.day(price.at)}, ${price.at.slice(11, 16)} UTC`} />
        </div>
        <EtfMonitor rows={monitorRows()} epoch={staking ? staking.epoch + 1 : null} earned={staking} />
      </Panel>

      {cost ? (
        <Panel
          id="cost"
          code="COST"
          title="ETF entry prices"
          meta="Arrival price of the SOL they hold"
          credit="cg"
          source={["cg-market-chart", "rpc-history", "rpc-signatures", "rpc-transaction", "cg-simple-price"]}
          className="xl:col-span-7 xl:col-start-1 xl:row-start-1"
          bodyClassName="flex flex-col"
          i={1}
        >
          <EntryCost {...cost} chips={fundChips()} />
        </Panel>
      ) : null}

      {/* the SOL funds and the funds on other chains share one box: a tab picks which */}
      <TabbedPanel
        label="Funds by chain"
        className="xl:col-span-8"
        i={2}
        tabs={[
          {
            id: "etf",
            code: "ETF",
            label: (
              <>
                SOL ETFs <span className="tabular-nums">{etfs.length}</span>
              </>
            ),
            title: "ETFs and ETPs",
            meta: "Issuer figure vs fund wallets and stake accounts",
            credit: walletCredit({ cg: false }),
            source: [...SOL_ONCHAIN, "issuer"],
            body: (
              <div className="overflow-x-auto">
                <table className="w-full text-[12px]">
                  <thead>
                    <tr>
                      <th className={th}>Fund</th>
                      <th className={thNum}>Disclosed</th>
                      <th className={th}>As of</th>
                      <th className={thNum}>On-chain</th>
                      <th className={thNum}>Coverage</th>
                      <th className={thNum}>Staked</th>
                      <th className={th}>Status</th>
                      <th className={thNum} title="Re-read the fund's addresses on Solana now, from your browser">
                        Proof
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {etfs.map((r) => (
                      <tr key={r.id} className={tr}>
                        <Name r={r} />
                        <td className={tdNum}>{r.disclosed ? <Sol n={r.disclosed.sol} /> : <span className="text-dim">not sourced</span>}</td>
                        <AsOf r={r} builtAt={builtAt} />
                        <td className={tdNum}>{r.onchain_sol === null ? <span className="text-dim">no wallets yet</span> : <Sol n={r.onchain_sol} />}</td>
                        <td className={tdNum} title={comparedWith(r)}>
                          <CoverageBar coverage={r.coverage} />
                        </td>
                        <td className={tdNum}>{f.pct(r.staked_share, { decimals: 0 })}</td>
                        <td className={td}>
                          <CoverageBadge status={r.status} short leftSince={r.left_since} />
                        </td>
                        <td className={`${td} text-right`}>{proof.has(r.id) ? <VerifyLink id={r.id} ticker={r.ticker ?? r.name} /> : <span className="text-dim">--</span>}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                {short.length ? (
                  <ul className="flex flex-col gap-1 border-t border-border px-3 py-2 font-sans text-[12px] text-muted-foreground">
                    {short.map((r) => (
                      <li key={r.id}>
                        <span className="text-foreground">{r.ticker ?? r.name}</span> is under 98%.{" "}
                        {r.left_since ? leftSinceNote(r.left_since) : `${f.pct(r.coverage)} of its figure is traced to its addresses so far. The rest is not attributed yet.`}
                      </li>
                    ))}
                  </ul>
                ) : null}
              </div>
            ),
          },
          // the US funds on the market: closing prices, premium to NAV and the day's flows
          ...(mkt
            ? [
                {
                  id: "mkt",
                  code: "MKT",
                  label: (
                    <>
                      US market <span className="tabular-nums">{mkt.rows.length}</span>
                    </>
                  ),
                  title: "US SOL ETFs on the market",
                  meta: `Closing prices and flows of ${mkt.as_of ? f.day(mkt.as_of) : "--"}`,
                  credit: "cg" as const,
                  source: ["av-quote", "soso-etf", "cg-market-chart"] as SourceId[],
                  body: <MarketTable m={mkt} />,
                },
              ]
            : []),
          ...(chains
            ? [
                {
                  ...chains,
                  label: (
                    <>
                      Other chains <span className="tabular-nums">{chainHolders("etf")}</span>
                    </>
                  ),
                },
              ]
            : []),
        ]}
      />

      {/* keys and validators per fund in one box, the news under it */}
      <div className="flex min-w-0 flex-col gap-3 xl:col-span-4">
        <TabbedPanel
          label="Custody and staking"
          className="xl:flex-1"
          i={3}
          tabs={[
            {
              id: "cust",
              code: "CUST",
              label: "Custody",
              title: "Custody concentration",
              meta: "Keys per fund",
              source: ["registry", "rpc-program-accounts"],
              body: (
                <div className="overflow-x-auto xl:max-h-[326px] xl:overflow-y-auto">
                  <table className="w-full text-[12px]">
                    <thead className="xl:sticky xl:top-0 xl:z-[1] xl:bg-card">
                      <tr>
                        <th className={th}>Fund</th>
                        <th className={thNum}>Keys</th>
                        <th className={thNum} title="Share of the SOL in wallets and stake accounts held by the largest key. Liquid staking tokens are left out.">
                          Top key
                        </th>
                        <th className={thNum}>Validators</th>
                      </tr>
                    </thead>
                    <tbody>
                      {custody.map((c) => (
                        <tr key={c.id} className={tr}>
                          <td className={td}>
                            <Link href={`/entity/${c.id}`} className="inline-flex items-center gap-1.5 align-middle font-semibold text-accent hover:underline">
                              <Logo src={rowOf.get(c.id) ? rowLogo(rowOf.get(c.id)!) : null} name={c.name} size={14} />
                              {c.ticker ?? c.name}
                            </Link>
                            {c.ticker ? <span className="ml-1.5 hidden text-[12px] text-muted-foreground min-[1340px]:inline">{f.shortName(c.name, "etf")}</span> : null}
                          </td>
                          <td className={tdNum}>{c.controlling_keys}</td>
                          <td className={tdNum}>{f.pct(c.largest_key_share, { decimals: 0 })}</td>
                          <td className={tdNum}>{c.validator_count}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ),
            },
            {
              id: "val",
              code: "VAL",
              label: "Validators",
              title: "Where funds stake",
              meta: (
                <Link href="/staking#val" className="hover:text-foreground">
                  All validators &rarr;
                </Link>
              ),
              source: ["rpc-vote-accounts", "rpc-program-accounts"],
              body: (
                <div className="overflow-x-auto xl:max-h-[326px] xl:overflow-y-auto">
                  <table className="w-full text-[12px]">
                    <thead className="xl:sticky xl:top-0 xl:z-[1] xl:bg-card">
                      <tr>
                        <th className={th}>Validator</th>
                        <th className={thNum}>Fund SOL</th>
                        <th className={thNum}>Of its stake</th>
                      </tr>
                    </thead>
                    <tbody>
                      {vals.map((v) => (
                        <tr key={v.vote} className={tr}>
                          <td className={`${td} max-w-[170px] truncate`} title={v.vote}>
                            {v.name ?? f.shortAddress(v.vote)}
                          </td>
                          <td className={tdNum}>
                            <Sol n={v.tracked_sol} />
                          </td>
                          <td className={tdNum}>{f.pct(v.tracked_share, { decimals: 0 })}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ),
            },
          ]}
        />
        <NewsPanel news={etfNews()} about="the SOL funds" i={4} />
      </div>

      {/* every reported US flow looked for on chain, failures included */}
      {flowCheck?.checks.length ? (
        <Panel
          id="flowcheck"
          code="TEST"
          title="Reported flows found on chain"
          meta="US fund flows vs fund transfers"
          credit="cg"
          source={["soso-etf", "cg-market-chart", "rpc-transaction", "registry"]}
          className="xl:col-span-12"
          i={5}
        >
          <FlowCheck data={flowCheck} />
        </Panel>
      ) : null}
    </div>
  );
}
