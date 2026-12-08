import type { Metadata } from "next";
import { Logo } from "@/components/logo";
import { rowLogo } from "@/lib/logos";
import Link from "next/link";
import { ChainHoldings } from "@/components/chain/chain-holdings";
import { LivePrice } from "@/components/terminal/live-total";
import { CountUp } from "@/components/terminal/count-up";
import { Kpi, Panel } from "@/components/terminal/panel";
import { CoverageBadge, CoverageBar, ExtLink, Sol } from "@/components/ui";
import { DisclosureAge } from "@/components/terminal/disclosure-age";
import { EntryCost } from "@/components/etf/entry-cost";
import { EtfMonitor, LiveOnchain, LiveOnchainNote } from "@/components/etf/etf-monitor";
import { monitorRows } from "@/lib/etf-monitor";
import { atLeast } from "@/lib/status";
import { type Row, etfNews, etfStaking, insights, rows, solPrice, terminalStats, underwater, walletCredit } from "@/lib/data";
import { NewsPanel } from "@/components/entity/news-panel";
import { SOL_ONCHAIN } from "@/lib/sources";
import * as f from "@/lib/format";
import { livePrices } from "@/lib/server/env";

const th = "h-7 px-2.5 text-left text-[12px] font-medium uppercase tracking-[0.12em] text-muted-foreground whitespace-nowrap";
const thNum = `${th} text-right`;
const td = "px-2.5 py-1.5 align-middle whitespace-nowrap";
const tdNum = `${td} text-right tabular-nums`;
const tr = "border-t border-border transition-colors hover:bg-muted/60";

function Name({ r }: { r: Row }) {
  return (
    <td className={td}>
      <Link href={`/entity/${r.id}`} className="group flex items-center gap-2.5">
        <Logo src={rowLogo(r)} name={r.name} size={16} />
        <span className="w-12 shrink-0 font-semibold text-accent">{r.ticker ?? "--"}</span>
        <span className="max-w-[120px] truncate text-foreground group-hover:underline min-[1400px]:max-w-[170px] 2xl:max-w-[260px]" title={r.name}>{r.name}</span>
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
  r.compared_on && r.compared_sol !== null ? `Against ${f.sol(r.compared_sol)} SOL on-chain on ${f.day(r.compared_on)}, the first snapshot after the disclosure` : undefined;

export const metadata: Metadata = {
  title: "ETFs",
  description: "Every SOL ETF and ETP: the SOL the issuer reports next to the SOL we can see in its wallets and stake accounts on Solana.",
};

export default function Etfs() {
  const builtAt = Date.now();
  const all = rows().filter((r) => r.kind === "etf");
  const etfs = all.filter((r) => r.kind === "etf").sort((a, b) => (b.disclosed?.sol ?? b.onchain_sol ?? 0) - (a.disclosed?.sol ?? a.onchain_sol ?? 0));
  const price = solPrice();
  const uw = underwater();
  const stats = terminalStats();
  // the last completed epoch's staking income; the epoch now is the one after it
  const staking = etfStaking();
  const ins = insights();
  const custody = [...ins.custody].sort((a, b) => b.onchain_sol - a.onchain_sol).slice(0, 7);
  const vals = [...ins.validators].sort((a, b) => b.tracked_sol - a.tracked_sol).slice(0, 7);

  const disclosedTotal = all.reduce((a, r) => a + (r.disclosed?.sol ?? 0), 0);
  const onchainTotal = all.reduce((a, r) => a + (r.onchain_sol ?? 0), 0);
  const withBoth = all.filter((r) => r.disclosed && r.onchain_sol !== null);
  const found = withBoth.filter((r) => atLeast(r.coverage)).length;

  return (
    <div className="grid grid-cols-1 gap-3 xl:grid-cols-12">
      <Panel code="MON" title="SOL ETF monitor" meta="Issuer figures vs SOL visible on Solana" credit={walletCredit()} className="xl:col-span-12" i={0}>
        <div className="grid lg:grid-cols-[minmax(0,1fr)_minmax(0,1.6fr)]">
          <div className="border-b border-border px-4 py-4 lg:border-r lg:border-b-0">
            <h1 className="font-sans text-[22px] leading-tight font-medium tracking-tight text-balance sm:text-[26px]">
              How much of the SOL the funds report can you see on Solana?
            </h1>
            <p className="mt-2 font-sans text-[13px] leading-relaxed text-muted-foreground text-pretty">
              Issuers publish the SOL behind each share. We trace the wallets and stake accounts that hold it, read them on mainnet every day and link every
              figure to its source.
            </p>
          </div>
          <div className="grid grid-cols-2 divide-border sm:grid-cols-4 sm:divide-x">
            <Kpi label="SOL disclosed" source={["issuer"]} value={<CountUp to={disclosedTotal} format="sol" />} note={`${all.filter((r) => r.disclosed).length} funds with an issuer figure`} />
            <Kpi label="On-chain" source={[...SOL_ONCHAIN, "rpc-live"]} value={<LiveOnchain daily={onchainTotal} />} note={<LiveOnchainNote daily={`${stats.wallets} attributed wallets`} />} />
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
              note="of their disclosed SOL found on-chain"
            />
            <Kpi label="SOL / USD" source={["cg-simple-price"]} value={price ? <span className="flex items-baseline gap-2 [&>span:last-child]:text-[12px]"><LivePrice coin="solana" usd={price.usd} /></span> : "--"} note={livePrices() || !price ? "Live" : `${f.day(price.at)}, ${price.at.slice(11, 16)} UTC`} />
          </div>
        </div>
        <EtfMonitor rows={monitorRows()} epoch={staking ? staking.epoch + 1 : null} earned={staking} />
      </Panel>

      {uw && price ? (
        <Panel id="cost" code="COST" title="What the ETFs paid" meta="Arrival price of the SOL they hold, daily price" credit="cg" source={["cg-market-chart", "rpc-history", "rpc-signatures", "rpc-transaction", "cg-simple-price"]} className="xl:col-span-12" i={1}>
          <EntryCost
            lots={uw.etf.lots.map((l) => [l.date, l.price, l.sol, l.funds.join(" ")])}
            avg={uw.etf.avg_entry}
            median={uw.etf.median_entry}
            dated={uw.etf.dated_sol}
            all={uw.etf.all_sol}
            excluded={uw.etf.excluded}
            funds={uw.etf.funds.map(({ ticker, dated, avg_entry }) => ({ ticker, dated, avg_entry }))}
            companies={uw.companies.map(({ id, name, sol, avg_cost }) => ({ id, name, sol, avg_cost }))}
            combined={uw.combined}
            price={price.usd}
          />
        </Panel>
      ) : null}

      <Panel id="etf" code="ETF" title="ETFs and ETPs" meta="Issuer figure vs fund wallets and stake accounts" credit={walletCredit({ cg: false })} source={[...SOL_ONCHAIN, "issuer"]} className="xl:col-span-8" i={2}>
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
                    <CoverageBadge status={r.status} short />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Panel>

      <div className="grid gap-3 xl:col-span-4">
        <Panel code="CUST" title="Custody concentration" meta="Keys per fund" source={["registry", "rpc-program-accounts"]} i={3}>
          <div className="overflow-x-auto">
          <table className="w-full text-[12px]">
            <thead>
              <tr>
                <th className={th}>Fund</th>
                <th className={thNum}>Keys</th>
                <th className={thNum} title="Share of the SOL in wallets and stake accounts held by the largest key. Liquid staking tokens are left out.">Top key</th>
                <th className={thNum}>Validators</th>
              </tr>
            </thead>
            <tbody>
              {custody.map((c) => (
                <tr key={c.id} className={tr}>
                  <td className={td}>
                    <Link href={`/entity/${c.id}`} className="font-semibold text-accent hover:underline">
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
        </Panel>
        <Panel code="VAL" title="Where funds stake" meta={<Link href="/staking" className="hover:text-foreground">All validators &rarr;</Link>} source={["rpc-vote-accounts", "rpc-program-accounts"]} i={4}>
          <div className="overflow-x-auto">
          <table className="w-full text-[12px]">
            <thead>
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
        </Panel>
      </div>
      <div className="xl:col-span-12">
        <ChainHoldings kind="etf" i={5} />
      </div>
      <div className="xl:col-span-12">
        <NewsPanel news={etfNews()} about="the SOL funds" i={6} />
      </div>
    </div>
  );
}
