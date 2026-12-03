import type { Metadata } from "next";
import Link from "next/link";
import { Boot } from "@/components/terminal/boot";
import { CountUp } from "@/components/terminal/count-up";
import { Kpi, Panel } from "@/components/terminal/panel";
import { CoverageBadge, CoverageBar, Change, ExtLink, Num, Sol, SolChange, Usd, coverageLevel } from "@/components/ui";
import { type Row, insights, latestPurchases, rows, solPrice, terminalStats } from "@/lib/data";
import * as f from "@/lib/format";
import { CgCredit } from "@/components/cg";

const th = "h-7 px-3 text-left text-[10px] font-medium uppercase tracking-[0.12em] text-muted-foreground whitespace-nowrap";
const thNum = `${th} text-right`;
const td = "px-3 py-1.5 align-middle whitespace-nowrap";
const tdNum = `${td} text-right tabular-nums`;
const tr = "border-t border-border transition-colors hover:bg-muted/60";

function Name({ r }: { r: Row }) {
  return (
    <td className={td}>
      <Link href={`/entity/${r.id}`} className="group flex items-baseline gap-2.5">
        <span className="w-12 shrink-0 font-semibold text-accent">{r.ticker ?? "--"}</span>
        <span className="max-w-[260px] truncate text-foreground group-hover:underline">{r.name}</span>
      </Link>
    </td>
  );
}

function AsOf({ r }: { r: Row }) {
  if (!r.disclosed) return <td className={`${td} text-dim`}>--</td>;
  const d = f.day(r.disclosed.as_of).toUpperCase();
  return <td className={`${td} text-muted-foreground`}>{r.disclosed.source_url ? <ExtLink href={r.disclosed.source_url}>{d}</ExtLink> : d}</td>;
}

export const metadata: Metadata = { title: "Terminal" };

export default function Terminal() {
  const all = rows();
  const etfs = all.filter((r) => r.kind === "etf").sort((a, b) => (b.disclosed?.sol ?? b.onchain_sol ?? 0) - (a.disclosed?.sol ?? a.onchain_sol ?? 0));
  const companies = all.filter((r) => r.kind === "company").sort((a, b) => (b.disclosed?.sol ?? 0) - (a.disclosed?.sol ?? 0));
  const price = solPrice();
  const stats = terminalStats();
  const ins = insights();
  const custody = [...ins.custody].sort((a, b) => b.onchain_sol - a.onchain_sol).slice(0, 7);
  const vals = [...ins.validators].sort((a, b) => b.tracked_sol - a.tracked_sol).slice(0, 7);
  const buys = latestPurchases(9);

  const disclosedTotal = all.reduce((a, r) => a + (r.disclosed?.sol ?? 0), 0);
  const onchainTotal = all.reduce((a, r) => a + (r.onchain_sol ?? 0), 0);
  const withBoth = all.filter((r) => r.disclosed && r.onchain_sol !== null);
  const verified = withBoth.filter((r) => coverageLevel(r.coverage) === "verified").length;

  const boot = [
    { text: "CONNECTING SOLANA MAINNET", value: stats.slot ? `SLOT ${stats.slot.toLocaleString("en-US")}` : "OK" },
    { text: "COINGECKO PUBLIC TREASURY API", value: `${stats.companies} COMPANIES` },
    { text: "ISSUER DISCLOSURES", value: `${stats.funds} FUNDS` },
    { text: "RESOLVING CUSTODY ACCOUNTS", value: `${stats.wallets} WALLETS, ${stats.stake_accounts} STAKE` },
    { text: "VERIFYING DISCLOSED VS ON-CHAIN", value: `${verified} OF ${withBoth.length} AT 98%+` },
  ];

  return (
    <div className="grid grid-cols-1 gap-3 xl:grid-cols-12">
      <Boot lines={boot} />
      <Panel code="MON" title="SOL treasury monitor" meta="Disclosed figures vs SOL visible on Solana" className="xl:col-span-12" i={0}>
        <div className="grid lg:grid-cols-[minmax(0,1fr)_minmax(0,1.6fr)]">
          <div className="border-b border-border px-4 py-4 lg:border-r lg:border-b-0">
            <h1 className="font-sans text-[22px] leading-tight font-medium tracking-tight text-balance sm:text-[26px]">
              How much of the SOL they report can you see on Solana?
            </h1>
            <p className="mt-2 font-sans text-[13px] leading-relaxed text-muted-foreground text-pretty">
              Public companies and ETFs disclose their SOL. We trace the wallets and stake accounts that hold it, read them on mainnet every day and link
              every figure to its source.
            </p>
          </div>
          <div className="grid grid-cols-2 divide-border sm:grid-cols-4 sm:divide-x">
            <Kpi label="SOL disclosed" value={<CountUp to={disclosedTotal} format="sol" afterBoot />} note={`${all.filter((r) => r.disclosed).length} companies and funds`} />
            <Kpi label="On-chain" value={<CountUp to={onchainTotal} format="sol" afterBoot />} note={`${stats.wallets} attributed wallets`} />
            <Kpi
              label="Funds verified"
              tone="text-positive"
              value={
                <>
                  {verified}
                  <span className="text-dim"> / {withBoth.length}</span>
                </>
              }
              note="98%+ of disclosed SOL found"
            />
            <Kpi label="SOL / USD" value={price ? <CountUp to={price.usd} format="usd" afterBoot /> : "--"} note={<>CoinGecko API, {f.day(price?.day)}</>} />
          </div>
        </div>
      </Panel>

      <Panel id="etf" code="ETF" title="ETFs and ETPs" meta="Issuer figure vs fund wallets and stake accounts" className="xl:col-span-8" i={1}>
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
                  <AsOf r={r} />
                  <td className={tdNum}>{r.onchain_sol === null ? <span className="text-dim">no wallets yet</span> : <Sol n={r.onchain_sol} />}</td>
                  <td className={tdNum}>
                    <CoverageBar coverage={r.coverage} />
                  </td>
                  <td className={tdNum}>{f.pct(r.staked_share, { decimals: 0 })}</td>
                  <td className={td}>
                    <CoverageBadge coverage={r.coverage} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Panel>

      <div className="grid gap-3 xl:col-span-4">
        <Panel code="CUST" title="Custody concentration" meta="Keys controlling each fund" i={2}>
          <table className="w-full text-[12px]">
            <thead>
              <tr>
                <th className={th}>Fund</th>
                <th className={thNum}>Keys</th>
                <th className={thNum}>Top key</th>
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
                  </td>
                  <td className={tdNum}>{c.controlling_keys}</td>
                  <td className={tdNum}>{f.pct(c.largest_key_share, { decimals: 0 })}</td>
                  <td className={tdNum}>{c.validator_count}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </Panel>
        <Panel code="VAL" title="Where funds stake" meta={<Link href="/insights" className="hover:text-foreground">All validators &rarr;</Link>} i={3}>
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
        </Panel>
      </div>

      <Panel id="trsy" code="TRSY" title="Treasury companies" meta={<>Holdings and purchases from filings. <CgCredit /></>} className="xl:col-span-8" i={4}>
        <div className="overflow-x-auto">
          <table className="w-full text-[12px]">
            <thead>
              <tr>
                <th className={th}>Company</th>
                <th className={thNum}>SOL held</th>
                <th className={th}>As of</th>
                <th className={thNum}>Value</th>
                <th className={thNum}>Avg cost</th>
                <th className={thNum}>Vs cost</th>
                <th className={thNum}>mNAV</th>
                <th className={th}>On-chain</th>
              </tr>
            </thead>
            <tbody>
              {companies.map((r) => (
                <tr key={r.id} className={tr}>
                  <Name r={r} />
                  <td className={tdNum}>
                    <Sol n={r.disclosed?.sol} />
                  </td>
                  <AsOf r={r} />
                  <td className={tdNum}>
                    <Usd n={r.value_usd} />
                  </td>
                  <td className={tdNum}>
                    <Usd n={r.avg_cost_usd} mode="detailed" />
                    {r.cost_basis_estimated ? <span className="ml-1 text-dim" title="Estimated from purchases">e</span> : null}
                  </td>
                  <td className={tdNum}>
                    <Change r={r.avg_cost_usd && price ? price.usd / r.avg_cost_usd - 1 : null} />
                  </td>
                  <td className={tdNum}>
                    <Num value={r.m_nav}>{f.ratio(r.m_nav)}</Num>
                  </td>
                  <td className={td}>
                    <CoverageBadge coverage={r.coverage} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="border-t border-border px-3 py-2 font-sans text-[11px] text-dim">
          e = estimated: CoinGecko reports no cost basis, so each purchase is valued at its reported price or that day&apos;s SOL price.
        </p>
      </Panel>

      <Panel code="FILE" title="Latest treasury filings" meta={<CgCredit />} className="xl:col-span-4" i={5}>
        <ul>
          {buys.map((b, i) => (
            <li key={`${b.id}-${b.day}-${i}`} className="border-t border-border px-3 py-2 first:border-t-0 hover:bg-muted/60">
              <div className="flex items-baseline justify-between gap-3 text-[12px]">
                <Link href={`/entity/${b.id}`} className="min-w-0 truncate hover:underline">
                  <span className="font-semibold text-accent">{b.ticker ?? "--"}</span> <span className="text-foreground">{b.name}</span>
                </Link>
                <SolChange n={b.holding_net_change} />
              </div>
              <div className="mt-0.5 flex items-baseline justify-between gap-3 text-[11px] text-muted-foreground">
                <span className="tabular-nums">
                  {f.day(b.day).toUpperCase()}
                  {b.value_usd ? <> &middot; {f.usd(b.value_usd)}</> : null}
                </span>
                {b.source_url ? <ExtLink href={b.source_url}>FILING</ExtLink> : null}
              </div>
            </li>
          ))}
        </ul>
      </Panel>
    </div>
  );
}
