import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { HoldingChart } from "@/components/holding-chart";
import { PurchaseHistory } from "@/components/mnav/purchase-history";
import { Panel } from "@/components/terminal/panel";
import { Ago } from "@/components/terminal/ago";
import { DisclosureAge } from "@/components/terminal/disclosure-age";
import { CoverageBadge, CoverageBar, ExtLink, RISK_NOTE, Sol, SolChange, solscan } from "@/components/ui";
import { ChainHolderPage, CoinTable, coinCredit } from "@/components/entity/chain-holder";
import { WhyPanel } from "@/components/entity/why-panel";
import { ReadTwice, ReadingTag } from "@/components/entity/read-twice";
import { OTHER_CHAINS, type SourceId, dataSource } from "@/lib/sources";
import { feedFor } from "@/lib/verify";
import { Logo } from "@/components/logo";
import { lstLogo, rowLogo } from "@/lib/logos";
import { dailyTest, holderCase } from "@/lib/cases";
import { chainHolder, chainHolderIds } from "@/lib/holder";
import { company, flows, flowsData, mnavData, onchainEntity, registryEntity, rewards, row, rows, secondReading, holderTransfers, largeMove, lstTopHolders, newsFor, solPrice, tokenized, validators } from "@/lib/data";
import { OpenOnHash } from "@/components/entity/open-on-hash";
import { NewsPanel } from "@/components/entity/news-panel";
import { TokenizedShares } from "@/components/entity/tokenized-shares";
import * as f from "@/lib/format";
import { leftSinceNote } from "@/lib/status";
import { STAKE_POOLS } from "@/lib/stake-pools";
import { marketOf } from "@/lib/market";
import { type Prices, coinLabel, riskLevel, simulate } from "@/lib/mnav";

export const dynamicParams = false;

export function generateStaticParams() {
  return [...new Set([...rows().map((r) => r.id), ...chainHolderIds()])].map((id) => ({ id }));
}

type Props = { params: Promise<{ id: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const id = (await params).id;
  const r = row(id);
  const h = r ? null : chainHolder(id);
  const who = r ?? h;
  if (!who) return { title: "Not found" };
  // the description says what the page proves, in one sentence a search result or a shared link can show
  const description = r
    ? r.disclosed
      ? `${r.name} reports ${f.sol(r.disclosed.sol)} SOL (${f.day(r.disclosed.as_of)}). ${r.onchain_sol !== null ? `${f.sol(r.onchain_sol)} SOL sits at the addresses attributed to it on Solana${r.coverage !== null ? `, ${f.pct(r.coverage)} of the figure` : ""}.` : "No addresses are attributed to it yet."}`
      : `${f.sol(r.onchain_sol)} SOL at the addresses attributed to ${r.name} on Solana.`
    : `${h!.name}: ${f.usd(h!.usd)} in ${h!.coins.map((c) => coinLabel(c.coin)).join(", ")} at ${h!.addresses.toLocaleString("en-US")} attributed addresses${h!.coverage !== null && h!.kind !== "government" ? `, ${f.pct(h!.coverage)} of what it discloses` : ""}.`;
  return { title: `${who.name}${who.ticker ? ` (${who.ticker})` : ""}`, description };
}

const th = "h-7 px-3 text-left text-[12px] font-medium uppercase tracking-[0.12em] text-muted-foreground whitespace-nowrap";
const thNum = `${th} text-right`;
const td = "px-3 py-1.5 whitespace-nowrap";
const tdNum = `${td} text-right tabular-nums`;
const utcShort = (iso: string) => `${f.day(iso)} ${iso.slice(11, 16)} UTC`;

const KIND_LABEL: Record<string, string> = {
  wallet: "Wallet",
  stake_account: "Stake account",
  token_account: "Token account",
  program_owned: "Program account",
  not_found: "Closed or empty",
};

export default async function EntityPage({ params }: Props) {
  const { id } = await params;
  const r = row(id);
  if (!r) {
    const h = chainHolder(id);
    if (!h) notFound();
    return <ChainHolderPage h={h} />;
  }
  const other = r.registry_id ? chainHolder(r.registry_id) : null;
  const price = solPrice();
  const c = r.coingecko_id ? company(r.coingecko_id) : null;
  const oc = r.registry_id ? onchainEntity(r.registry_id) : null;
  const twice = oc ? secondReading() : null;
  // GeckoTerminal is credited only where Coingecko's on-chain API read one of this holder's wallets or token accounts.
  const cgRead = !!oc && (oc.wallets.some((w) => w.reading?.source === "coingecko") || !!oc.lst_holdings?.some((t) => t.source === "coingecko"));
  // the sources behind this holder's on-chain SOL, for sources mode: only those actually read for it
  const chainSrc: SourceId[] = oc
    ? [
        ...(cgRead ? (["cg-wallet-balances"] as const) : []),
        "rpc-accounts",
        ...(oc.stake_accounts.length ? (["rpc-program-accounts"] as const) : []),
        ...(oc.lst_holdings?.length ? (["rpc-token-accounts", "cg-tokens-multi"] as const) : []),
      ]
    : [];
  const disclosedSrc: SourceId[] = r.kind === "etf" ? ["issuer"] : ["cg-treasury-coin"];
  const feed = feedFor(r.id);
  const epoch = oc ? (rewards()?.epochs[0] ?? null) : null;
  const income = epoch && r.registry_id ? (epoch.holders[r.registry_id] ?? null) : null;
  const names = Object.fromEntries(Object.entries(validators()?.validators ?? {}).map(([vote, v]) => [vote, v.name]).filter((e): e is [string, string] => !!e[1]));
  const reg = r.registry_id ? registryEntity(r.registry_id) : null;
  const evidence = new Map(reg?.wallets.map((w) => [w.address, w]) ?? []);
  const fl = flows(r);
  const why = holderCase(r.registry_id ?? r.id);
  const ts = (d: string) => Date.parse(`${d}T00:00:00Z`);
  const chainSeries: [number, number][] = fl.filter((x) => x.onchain_sol !== null).map((x) => [ts(x.day), x.onchain_sol!] as [number, number]).reverse();
  const disclosedSeries: [number, number][] = fl.filter((x) => x.disclosed_sol !== null).map((x) => [ts(x.day), x.disclosed_sol!] as [number, number]).reverse();

  // real transactions of this fund (Flows page data)
  const fd = flowsData();
  const fi = fd && r.registry_id ? fd.funds.findIndex((x) => x.id === r.registry_id) : -1;
  const now = fd ? Date.parse(fd.fetched_at) : 0;
  const tx = fd && fi >= 0 ? fd.events.filter((e) => e.f === fi) : [];
  const t30 = fd && fi >= 0 ? fd.totals["30"][fi] : null;
  const net30 = t30 ? t30.in - t30.out : null;
  const mq = r.kind === "etf" ? marketOf(r.id) : null;
  // the 30-day transfer list: Coingecko's wallet transfers, and Solana RPC for the moves it does not show
  const ht = r.registry_id ? holderTransfers(r.registry_id) : null;
  // a holder with no plain wallet: every transfer row comes from Solana RPC
  const stakeOnly = !!oc && !oc.wallets.some((w) => w.kind === "wallet");
  // on-chain balance over the flow window, rebuilt backwards from today's balance and each IN or OUT
  const rebuilt: [number, number][] = [];
  if (oc && tx.length && fd) {
    let bal = oc.total_sol;
    rebuilt.push([now, bal]);
    for (const e of tx) {
      if (e.k !== "IN" && e.k !== "OUT") continue;
      rebuilt.push([e.t, bal]);
      bal += e.k === "IN" ? -e.s : e.s;
      rebuilt.push([e.t - 1, bal]);
    }
    rebuilt.push([now - fd.window_days * 86_400_000, bal]);
    rebuilt.reverse();
  }

  // risk score for treasury companies, at the snapshot prices
  const md = r.kind === "company" ? mnavData() : null;
  const mc = md?.companies.find((x) => x.id === r.id) ?? null;
  const px: Prices = Object.fromEntries(Object.entries(md?.prices ?? {}).map(([k, v]) => [k, v.usd]));
  const sim = mc ? simulate(mc, px, px, { shocks: {}, beta: 1 }) : null;
  const vsCost = r.avg_cost_usd && price ? price.usd / r.avg_cost_usd - 1 : null;
  const moved = r.registry_id ? largeMove(r.registry_id) : null;
  const gap = r.status === "partial" || r.status === "not_found" ? (r.disclosed?.sol ?? 0) - (r.compared_sol ?? 0) : null;
  const asOf = r.disclosed ? (r.disclosed.source_url ? <ExtLink href={r.disclosed.source_url}>{f.day(r.disclosed.as_of)}</ExtLink> : f.day(r.disclosed.as_of)) : null;

  const kpis = [
    {
      l: "Disclosed",
      s: disclosedSrc,
      v: <Sol n={r.disclosed?.sol} />,
      note: r.disclosed ? (
        <>
          {asOf}
          {r.kind === "etf" ? <DisclosureAge asOf={r.disclosed.as_of} builtAt={Date.now()} long /> : null}
        </>
      ) : (
        "not sourced yet"
      ),
    },
    { l: "Seen on Solana", s: chainSrc, v: <Sol n={r.onchain_sol} />, note: oc ? `today, slot ${oc.slot.toLocaleString("en-US")}` : "no wallets attributed yet" },
    {
      l: "Coverage",
      s: [...disclosedSrc, ...chainSrc],
      v: <CoverageBar coverage={r.coverage} />,
      note: r.left_since
        ? `${f.pct(r.left_since.coverage)} on ${f.day(r.left_since.on)}`
        : r.compared_on && r.compared_sol !== null
          ? `against ${f.sol(r.compared_sol)} SOL on-chain on ${f.day(r.compared_on)}`
          : "on-chain / disclosed",
    },
    ...(r.kind === "company"
      ? [
          { l: "SOL vs avg cost", s: ["cg-transactions", "cg-market-chart", "cg-simple-price"] as SourceId[], v: <span className={vsCost === null ? "" : vsCost >= 0 ? "text-positive" : "text-negative"}>{f.pct(vsCost, { signed: true, decimals: 0 })}</span>, note: `avg ${f.usd(r.avg_cost_usd, "detailed")}${r.cost_basis_estimated ? ", estimated" : ""}` },
          {
            l: "mNAV",
            s: ["cg-treasury-entity", "cg-simple-price"] as SourceId[],
            v: <span className={sim?.mnav && sim.mnav < 1 ? "text-negative" : ""}>{f.ratio(sim?.mnav)}</span>,
            note: sim?.mnav ? `trades ${sim.mnav < 1 ? "below" : "above"} the crypto it holds` : "none on Coingecko",
          },
        ]
      : [
          { l: "Staked", s: ["rpc-program-accounts"] as SourceId[], v: f.pct(r.staked_share), note: "of on-chain SOL" },
          // a US fund's closing share price (Alpha Vantage) and premium to NAV (SoSoValue)
          ...(mq?.quote
            ? [
                {
                  l: "Share price",
                  s: ["av-quote", "soso-etf"] as SourceId[],
                  v: (
                    <span className="flex items-baseline gap-2">
                      {f.usd(mq.quote.price, "detailed")}
                      <span className={`text-[12px] ${mq.quote.change_pct === 0 ? "text-muted-foreground" : mq.quote.change_pct > 0 ? "text-positive" : "text-negative"}`}>{f.pct(mq.quote.change_pct, { signed: true, decimals: 2 })}</span>
                    </span>
                  ),
                  note: `close ${f.day(mq.quote.day).replace(/ \d{4}$/, "")}${mq.fund?.premium !== null && mq.fund?.premium !== undefined ? `, ${f.pct(mq.fund.premium, { signed: true, decimals: 2 })} to NAV` : ""}`,
                },
              ]
            : []),
          { l: "Net flow, 30d", s: ["rpc-signatures", "rpc-transaction"] as SourceId[], v: <span className={net30 === null || net30 === 0 ? "" : net30 > 0 ? "text-positive" : "text-negative"}>{net30 === null ? "--" : `${net30 > 0 ? "+" : net30 < 0 ? "-" : ""}${f.sol(Math.abs(net30))}`}</span>, note: t30 ? (
              <>
                {f.count(t30.count, "transaction")}
                {t30.last ? (
                  <>
                    , last <Ago t={t30.last} />
                  </>
                ) : null}
              </>
            ) : "no data" },
        ]),
  ];

  return (
    <div className="space-y-3">
      <OpenOnHash />
      <header className="border border-border bg-card">
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2 border-b border-border px-4 py-3">
          <Link href={r.kind === "etf" ? "/etfs" : "/treasuries#trsy"} className="text-[12px] tracking-wider text-muted-foreground hover:text-accent">
            &larr; {r.kind === "etf" ? "ETFs" : "TREASURIES"}
          </Link>
          <Logo src={rowLogo(r)} name={r.name} size={28} />
          {r.ticker && <span className="text-[22px] font-semibold tracking-tight text-accent">{r.ticker}</span>}
          <h1 className="font-sans text-[20px] font-medium tracking-tight">{r.name}</h1>
          {feed ? (
            <a href={feed} className="text-[12px] tracking-wider text-muted-foreground hover:text-accent" title="What it reports next to what the chain shows, as JSON">
              JSON
            </a>
          ) : null}
          <CoverageBadge status={r.status} unit="SOL" oldAsOf={r.old ? r.disclosed?.as_of : null} leftSince={r.left_since} />
          <span className="border border-border-strong px-1.5 text-[12px] tracking-wider text-muted-foreground">{r.kind === "etf" ? "ETF / ETP" : "TREASURY CO."}</span>
          <span className="text-[12px] text-muted-foreground">{[r.issuer, r.country].filter(Boolean).join(", ")}</span>
          <span className="ml-auto flex items-center gap-3">
            {why ? (
              <a href="#why" className="text-[12px] tracking-wider text-accent hover:underline">
                WHY THESE ADDRESSES &darr;
              </a>
            ) : null}
            {r.kind === "company" && (
              <Link href={`/treasuries?sel=${r.id}`} className="text-[12px] tracking-wider text-accent hover:underline">
                CUSHION &rarr;
              </Link>
            )}
            {oc ? (
              <Link href={`/receipt/${r.id}?verify=1`} className="flex h-7 items-center bg-accent px-2.5 text-[12px] font-semibold tracking-wider text-accent-foreground hover:brightness-110">
              VERIFY LIVE
            </Link>
            ) : null}
          </span>
        </div>
        <dl className={`grid grid-cols-2 divide-border sm:divide-x ${kpis.length > 5 ? "sm:grid-cols-3 xl:grid-cols-6" : "sm:grid-cols-5"}`}>
          {kpis.map((k) => (
            <div key={k.l} data-source={dataSource(k.s)} data-source-at="title" className="min-w-0 px-4 py-2.5">
              <dt className="text-[12px] uppercase tracking-[0.16em] text-muted-foreground">{k.l}</dt>
              <dd className="mt-1 text-[20px] tabular-nums">{k.v}</dd>
              <dd className="text-[12px] text-dim">{k.note}</dd>
            </div>
          ))}
        </dl>
        {moved ? (
          <p className="border-t border-border px-4 py-2 font-sans text-[12px]" data-source={dataSource(["rpc-signatures", "rpc-transaction"])} data-source-at="title">
            {f.sol(moved.sol)} SOL moved from its known wallets on {f.day(moved.day)}: {f.count(moved.transfers, "transfer")} to {f.count(moved.addresses, "other address", "other addresses")}.{" "}
            <a href="#flow" className="text-accent hover:underline">
              Transfers &darr;
            </a>
          </p>
        ) : null}
        {r.status === "not_attributed" && r.disclosed ? (
          <p className="border-t border-border px-4 py-2 font-sans text-[12px] text-muted-foreground">
            No addresses are attributed to this {r.kind === "etf" ? "fund" : "company"} yet, so its {f.sol(r.disclosed.sol)} SOL is not checked on-chain. It is not a finding about the {r.kind === "etf" ? "fund" : "company"}.
          </p>
        ) : r.left_since && r.disclosed ? (
          <p className="border-t border-border px-4 py-2 font-sans text-[12px] text-muted-foreground">
            The last figure is from {f.day(r.disclosed.as_of)}. {leftSinceNote(r.left_since)}
          </p>
        ) : gap !== null && gap > 0 ? (
          <p className="border-t border-border bg-partial-bg px-4 py-2 font-sans text-[12px]">
            About {f.sol(gap)} SOL of the disclosed figure is not yet found on-chain. Usually some custody wallets are not attributed yet; it is not a finding about the{" "}
            {r.kind === "etf" ? "fund" : "company"}.
          </p>
        ) : null}
      </header>

      <div className="grid grid-cols-1 gap-3 xl:grid-cols-12">
        <div className="space-y-3 xl:col-span-8">
          {other ? (
            <Panel code="XCH" title="On other chains" meta={`${f.usd(other.usd)} at ${other.addresses} more addresses`} credit={coinCredit(other)} source={[...OTHER_CHAINS, "cg-simple-price"]} i={0}>
              <CoinTable h={other} />
            </Panel>
          ) : null}
          <Panel code="HOLD" title="Disclosed vs on-chain" meta={c ? "Reported holdings and attributed wallets, daily" : "Issuer figure and attributed wallets, daily"} credit={cgRead ? (c ? ["cg", "gt"] : "gt") : c ? "cg" : undefined} source={[c ? "cg-holding-chart" : "issuer", ...chainSrc]} i={0}>
            {c ? (
              <HoldingChart points={c.holding_chart.holdings} onchain={chainSeries} label="Disclosed: company filings. On-chain: attributed wallets, daily." />
            ) : rebuilt.length > 2 ? (
              <HoldingChart
                points={disclosedSeries}
                onchain={rebuilt}
                label={`Disclosed: issuer figure. On-chain: rebuilt from today's balance and every transaction of 1 SOL or more over ${fd!.window_days} days; staking rewards not included.`}
              />
            ) : disclosedSeries.length || chainSeries.length ? (
              <HoldingChart points={disclosedSeries} onchain={chainSeries} label="Disclosed: issuer figure. On-chain: attributed wallets, daily." />
            ) : (
              <p className="px-4 py-3 text-muted-foreground">No series recorded yet.</p>
            )}
          </Panel>

          {why ? <WhyPanel id={r.id} c={why} status={r.status} coverage={r.coverage} asOf={r.disclosed?.as_of ?? null} unit="SOL" oldAsOf={r.old ? (r.disclosed?.as_of ?? null) : null} leftSince={r.left_since} test={dailyTest(fl)} verify={!!oc} i={1} /> : null}

          {r.kind === "company" && c ? (
            <Panel code="BUYS" title="Every SOL purchase" meta={f.count(c.transactions.length, "filing")} credit="cg" source={["cg-transactions", "cg-market-chart"]} i={1}>
              <PurchaseHistory id={r.id} coin="solana" livePrice={price?.usd ?? null} heading={false} />
              <details className="border-t border-border">
                <summary className="cursor-pointer px-3 py-2 text-[12px] tracking-wider text-muted-foreground hover:text-foreground">{c.transactions.length === 1 ? "THE FILING" : `ALL ${c.transactions.length} FILINGS`}</summary>
                <div className="max-h-[360px] overflow-auto">
                  <table className="w-full text-[12px]">
                    <thead className="sticky top-0 bg-panel-head">
                      <tr>
                        <th className={th}>Date</th>
                        <th className={thNum}>Change</th>
                        <th className={thNum}>Balance</th>
                        <th className={thNum}>Value</th>
                        <th className={th}>Source</th>
                      </tr>
                    </thead>
                    <tbody>
                      {[...c.transactions].reverse().map((t, i) => (
                        <tr key={`${t.day}-${i}`} className="border-t border-border">
                          <td className={`${td} text-muted-foreground`}>{t.day}</td>
                          <td className={tdNum}>
                            <SolChange n={t.holding_net_change} />
                          </td>
                          <td className={tdNum}>{f.sol(t.holding_balance)}</td>
                          <td className={tdNum}>
                            {f.usd(t.value_usd)}
                            {t.value_usd_source === "computed_sol_daily_price" ? "*" : t.value_usd_source === "computed_sol_daily_price_cg_off" ? <span title={`Coingecko lists ${f.usd(t.coingecko_value_usd ?? null)}, over 2x off that day's SOL price, so it is valued at the day's price.`}>†</span> : ""}
                          </td>
                          <td className={td}>{t.source_url ? <ExtLink href={t.source_url}>filing</ExtLink> : "--"}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </details>
            </Panel>
          ) : null}

          {tx.length || ht?.rows.length || r.kind === "etf" ? (
            <Panel code="FLOW" title="Transfers on Solana" credit={ht?.coingecko ? "gt" : undefined} source={["cg-wallet-transfers", "rpc-signatures", "rpc-transaction"]} meta={<Link href="/staking#flow" className="hover:text-foreground">All funds &rarr;</Link>} i={2}>
              {t30 && (
                <div className="grid grid-cols-4 divide-x divide-border border-b border-border text-[12px]">
                  {[
                    { l: "In, 30d", v: f.sol(t30.in), cls: "text-positive" },
                    { l: "Out, 30d", v: f.sol(t30.out), cls: "text-negative" },
                    { l: "Staked", v: f.sol(t30.staked), cls: "text-accent" },
                    { l: "Unstaked", v: f.sol(t30.unstaked), cls: "" },
                  ].map((k) => (
                    <div key={k.l} className="px-3 py-2">
                      <p className="text-[12px] uppercase tracking-[0.14em] text-muted-foreground">{k.l}</p>
                      <p className={`mt-0.5 text-[15px] tabular-nums ${k.cls}`}>{k.v}</p>
                    </div>
                  ))}
                </div>
              )}
              {ht?.rows.length ? (
                <ul className="max-h-[300px] overflow-auto">
                  {ht.rows.slice(0, 60).map((e) => (
                    <li key={e.id} className="border-t border-border first:border-t-0 hover:bg-muted/60">
                      <a href={`https://solscan.io/tx/${e.sig}`} target="_blank" rel="noopener noreferrer" className="flex items-baseline gap-3 px-3 py-1.5 text-[12px]">
                        <Ago t={e.t} className="w-14 shrink-0 text-[12px] text-dim tabular-nums" />
                        <span className={`w-[62px] shrink-0 text-[12px] font-semibold tracking-wider ${e.k === "IN" ? "text-positive" : e.k === "OUT" ? "text-negative" : e.k === "STAKE" ? "text-accent" : "text-muted-foreground"}`}>{e.k}</span>
                        <span className="tabular-nums">
                          {f.sol(e.amount, "detailed")} {e.symbol}
                        </span>
                        <span className="ml-auto min-w-0 truncate text-muted-foreground">{e.c ? (e.k === "MOVE" || e.k === "REDEEM" || e.k === "MINT" ? e.c : `${e.k === "IN" || e.k === "UNSTAKE" ? "from" : "to"} ${e.c}`) : ""}</span>
                        <span className="w-[70px] shrink-0 text-right text-[12px] text-dim" title={e.src === "coingecko" ? "Coingecko wallet transfers" : "Solana RPC: a move into or out of a stake account, which Coingecko's wallet transfers do not cover, or one newer than its last update"}>
                          {e.src === "coingecko" ? "Coingecko" : "Solana RPC"}
                        </span>
                      </a>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="px-3 py-3 text-muted-foreground">No transfers of 1 SOL or more in the last 30 days.</p>
              )}
              <p className="border-t border-border px-3 py-1.5 font-sans text-[12px] text-dim">
                IN and OUT are coins reaching or leaving the wallets attributed to this {r.kind === "etf" ? "fund" : "company"}, MOVE is between two of them, REDEEM a liquid staking token handed back to its pool for SOL; 1 SOL or more.
                {ht?.total
                  ? stakeOnly
                    ? ` ${r.ticker ?? r.name} keeps its SOL in stake accounts only, and Coingecko's wallet transfers cover wallets, so all ${f.count(ht.total, "transfer")} (last 30 days) come from Solana RPC.`
                    : ` Coingecko read ${ht.coingecko} of ${f.count(ht.total, "transfer")} (last 30 days). The rest come from Solana RPC: moves into or out of stake accounts, which Coingecko's wallet transfers do not cover, and moves newer than its last update.`
                  : ""}
              </p>
            </Panel>
          ) : null}

          {fl.length >= 3 ? (
            <Panel code="SNAP" title="Daily snapshots" meta="Change from one recorded day to the next" source={chainSrc} i={3}>
              <div className="max-h-[320px] overflow-auto">
                <table className="w-full text-[12px]">
                  <thead className="sticky top-0 bg-panel-head">
                    <tr>
                      <th className={th}>Day</th>
                      <th className={thNum}>Disclosed</th>
                      <th className={thNum}>Change</th>
                      <th className={thNum}>On-chain</th>
                      <th className={thNum}>Change</th>
                    </tr>
                  </thead>
                  <tbody>
                    {fl.slice(0, 60).map((x) => (
                      <tr key={x.day} className="border-t border-border">
                        <td className={`${td} text-muted-foreground`}>{x.day}</td>
                        <td className={tdNum}>{f.sol(x.disclosed_sol)}</td>
                        <td className={tdNum}>
                          <SolChange n={x.disclosed_change} />
                        </td>
                        <td className={tdNum}>{f.sol(x.onchain_sol)}</td>
                        <td className={tdNum}>
                          <SolChange n={x.onchain_change} />
                          {x.added_addresses ? (
                            <span className="block font-sans text-[11px] text-dim">Tracking expanded by {f.count(x.added_addresses, "address", "addresses")}</span>
                          ) : null}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </Panel>
          ) : null}
        </div>

        <div className="space-y-3 xl:col-span-4">
          {sim ? (
            <Panel code="RISK" title="Risk score" meta={<Link href={`/treasuries?sel=${r.id}`} className="hover:text-foreground">Cushion &rarr;</Link>} credit="cg" source={["cg-treasury-entity", "cg-simple-price"]} i={1}>
              <div className="flex items-baseline gap-3 px-4 pt-3">
                <span className={`text-[34px] leading-none tabular-nums ${sim.risk === null ? "text-dim" : sim.risk >= 67 ? "text-negative" : sim.risk >= 34 ? "text-accent" : "text-positive"}`}>{sim.risk ?? "--"}</span>
                <span className="text-muted-foreground">{riskLevel(sim.risk) ?? ""}</span>
              </div>
              <dl className="grid grid-cols-2 gap-px px-4 py-3 text-[12px]">
                <dt className="text-muted-foreground">From cost</dt>
                <dd className="text-right tabular-nums">{sim.riskParts.cost === null ? "--" : Math.round(sim.riskParts.cost * 100)}</dd>
                <dt className="text-muted-foreground">From valuation</dt>
                <dd className="text-right tabular-nums">{sim.riskParts.valuation === null ? "--" : Math.round(sim.riskParts.valuation * 100)}</dd>
                <dt className="text-muted-foreground">mNAV</dt>
                <dd className="text-right tabular-nums">{f.ratio(sim.mnav)}</dd>
              </dl>
              <p className="border-t border-border px-4 py-2 font-sans text-[12px] text-dim">{RISK_NOTE}</p>
            </Panel>
          ) : null}

          <TokenizedShares t={tokenized(r.coingecko_id, r.id, r.registry_id)} i={1} />

          {oc ? (
            <Panel code="CHAIN" title="On Solana" source={chainSrc} meta={`slot ${oc.slot.toLocaleString("en-US")}`} credit={cgRead || oc.lst_holdings?.some((t) => (t.sol ?? 0) > 0 && !STAKE_POOLS[t.mint]) ? "gt" : undefined} i={2}>
              {[
                { l: "Stake accounts", v: oc.stake_sol, note: f.count(oc.stake_account_count, "account") },
                { l: "Wallets", v: oc.wallet_sol, note: f.count(oc.wallets.filter((w) => w.kind === "wallet").length, "wallet") },
                {
                  l: "Liquid staking tokens",
                  v: oc.lst_sol,
                  note: (
                    <>
                      {[...new Map((oc.lst_holdings ?? []).map((t) => [t.mint, t.symbol])).entries()].map(([mint, symbol]) => (
                        <span key={mint} className="mr-1.5 inline-flex items-center gap-1 whitespace-nowrap">
                          <Logo src={lstLogo(mint)} name={symbol} size={12} />
                          {symbol},
                        </span>
                      ))}
                      in SOL
                    </>
                  ),
                },
              ].map((x) => (
                <div key={x.l} className="flex items-baseline gap-3 border-t border-border px-4 py-2 first:border-t-0">
                  <span className="min-w-0 flex-1">
                    {x.l} <span className="text-[12px] text-dim">{x.note}</span>
                  </span>
                  <span className="tabular-nums">{f.sol(x.v)}</span>
                  <span className="w-12 text-right text-[12px] text-muted-foreground tabular-nums">{oc.total_sol ? f.pct(x.v / oc.total_sol, { decimals: 0 }) : ""}</span>
                </div>
              ))}
              <div className="border-t border-border px-4 py-2 text-[12px]">
                Staked <span className="text-accent tabular-nums">{f.pct(oc.staked_share)}</span>
                <span className="text-dim"> of on-chain SOL is in active stake</span>
                {oc.lst_sol > 0 && oc.total_sol ? (
                  <>
                    , <span className="tabular-nums">{f.pct(oc.lst_sol / oc.total_sol)}</span>
                    <span className="text-dim"> in liquid staking tokens, staked through their pool</span>
                  </>
                ) : null}
                {oc.lst_holdings?.some((t) => (t.sol ?? 0) > 0) ? (
                  <p className="mt-1 text-dim">
                    {oc.lst_holdings.some((t) => (t.sol ?? 0) > 0 && !STAKE_POOLS[t.mint]) ? (
                      <>
                        Valued at on-chain token prices in SOL
                        {oc.lst_holdings.some((t) => (t.sol ?? 0) > 0 && STAKE_POOLS[t.mint]) ? ", or SOL per token in the stake pool where the market is too thin." : "."}
                      </>
                    ) : (
                      "Valued at the SOL per token in each stake pool, read on Solana."
                    )}
                  </p>
                ) : null}
                {r.registry_id
                  ? lstTopHolders(r.registry_id).map((t) => (
                      <p key={t.mint} className="mt-1" data-source="cg-top-holders">
                        <span className="text-muted-foreground">Coingecko&apos;s top holders of {t.symbol}: </span>
                        {t.best ? (
                          <>
                            <a href={`#w-${t.best.address}`} className="text-link underline-offset-2 hover:underline">
                              #{t.best.rank} is this company&apos;s wallet {f.shortAddress(t.best.address)}
                            </a>{" "}
                            <span className="tabular-nums">({f.pct(t.best.share)} of supply)</span>.
                            <span className="text-dim">
                              {" "}
                              {t.ranks.length > 1 ? `Its wallets at ranks ${t.ranks.join(", ")} hold ` : "It holds "}
                              <span className="tabular-nums">{f.pct(t.own_share)}</span> of supply, <span className="tabular-nums">{f.pct(t.own_of_top, { decimals: 0 })}</span> of what the top{" "}
                              {t.holders} hold together.
                            </span>
                          </>
                        ) : (
                          <span>none of the top {t.holders} is a wallet attributed to this company.</span>
                        )}
                        <span className="text-dim"> As of {utcShort(t.as_of)}.</span>
                      </p>
                    ))
                  : null}
                {epoch ? (
                  <p className="mt-1">
                    <Link href="/staking#rwd" className="text-muted-foreground hover:text-foreground">
                      Staking income, epoch {epoch.epoch}:
                    </Link>{" "}
                    {income?.paid ? (
                      <>
                        <span className="tabular-nums">+{f.sol(income.sol, "detailed")} SOL</span>
                        {price ? <span className="text-dim"> ({f.usd(income.sol * price.usd)})</span> : null}, <span className="tabular-nums">{f.pct(income.rate, { decimals: 2 })}</span>
                        <span className="text-dim"> a year on the stake it was paid on</span>
                      </>
                    ) : oc.lst_sol > 0 ? (
                      <span className="text-dim">through its liquid staking tokens, whose rewards show in their price</span>
                    ) : (
                      <span className="text-dim">not staked</span>
                    )}
                  </p>
                ) : null}
              </div>
            </Panel>
          ) : (
            <Panel code="CHAIN" title="On Solana" i={2}>
              <p className="px-4 py-3 font-sans text-[12px] text-muted-foreground">
                No wallets are attributed to this {r.kind === "etf" ? "fund" : "company"} yet, so its holdings are not yet checked on-chain.
              </p>
            </Panel>
          )}

          {oc?.validators.length ? (
            <Panel code="VAL" title="Validators" meta={f.count(oc.validators.length, "validator")} source={["rpc-vote-accounts", "rpc-program-accounts"]} i={3}>
              <ul>
                {oc.validators.slice(0, 10).map((v) => {
                  const share = v.delegated_sol / (oc.active_stake_sol || 1);
                  return (
                    <li key={v.voter} className="border-t border-border px-4 py-1.5 first:border-t-0">
                      <div className="flex items-baseline gap-2 text-[12px]">
                        <ExtLink href={solscan(v.voter)} className="min-w-0 flex-1 truncate">
                          {names[v.voter] ?? f.shortAddress(v.voter)}
                        </ExtLink>
                        <span className="tabular-nums">{f.sol(v.delegated_sol)}</span>
                        <span className="w-12 text-right text-muted-foreground tabular-nums">{f.pct(share, { decimals: 1 })}</span>
                      </div>
                      <div className="mt-1 h-0.5 bg-border">
                        <div className="h-full bg-accent" style={{ width: `${Math.min(100, share * 100)}%` }} />
                      </div>
                    </li>
                  );
                })}
              </ul>
            </Panel>
          ) : null}

          {oc ? (
            <Panel code="ADDR" title="Attributed addresses" source={["registry", ...chainSrc]} meta={`${f.count(oc.wallets.length, "address", "addresses")}, ${f.count(oc.stake_accounts.length, "stake account")}`} i={4}>
              <ReadTwice
                readings={oc.wallets
                  .filter((w) => w.kind === "wallet")
                  .map((w) => ({ address: w.address, ...(twice?.wallets[w.address] ?? { rpc: w.sol, cg: null, rpc_at: oc.fetched_at, cg_at: null }) }))}
                within={twice?.agree_within_sol ?? 0.01}
                stake={oc.stake_accounts}
              />
              <details>
                <summary className="cursor-pointer px-4 py-2 text-[12px] tracking-wider text-muted-foreground hover:text-foreground">ADDRESSES AND EVIDENCE</summary>
                <ul className="max-h-[360px] overflow-auto">
                  {oc.wallets.map((w) => {
                    const ev = evidence.get(w.address);
                    return (
                      <li key={w.address} id={`w-${w.address}`} className="scroll-mt-32 border-t border-border px-4 py-1.5 text-[12px] target:bg-accent-soft">
                        <div className="flex items-baseline gap-2">
                          <ExtLink href={solscan(w.address)} className="font-mono">
                            {f.shortAddress(w.address)}
                          </ExtLink>
                          <span className="text-[12px] text-dim">{KIND_LABEL[w.kind] ?? w.kind}</span>
                          {w.reading ? <ReadingTag r={w.reading} /> : null}
                          <span className="ml-auto tabular-nums">{f.sol(w.sol)}</span>
                        </div>
                        {ev ? (
                          <>
                            <p className="text-[12px] text-muted-foreground">
                              {ev.label_status === "manual_verified" ? "Analyst verified" : "Found by heuristic"}, {f.pct(ev.confidence, { decimals: 0 })}
                              {ev.evidence.slice(0, 2).map((e, i) => (
                                <span key={i}>
                                  {", "}
                                  {e.url ? <ExtLink href={e.url}>{e.description}</ExtLink> : e.description}
                                </span>
                              ))}
                            </p>
                            {ev.evidence.length > 2 ? (
                              <details className="text-[12px] text-muted-foreground">
                                <summary className="cursor-pointer text-dim hover:text-foreground">{ev.evidence.length - 2} more evidence</summary>
                                <ul className="flex flex-col gap-0.5 pl-3">
                                  {ev.evidence.slice(2).map((e, i) => (
                                    <li key={i}>{e.url ? <ExtLink href={e.url}>{e.description}</ExtLink> : e.description}</li>
                                  ))}
                                </ul>
                              </details>
                            ) : null}
                          </>
                        ) : null}
                      </li>
                    );
                  })}
                </ul>
              </details>
              {oc.stake_accounts.length ? (
                <details className="border-t border-border">
                  <summary className="cursor-pointer px-4 py-2 text-[12px] tracking-wider text-muted-foreground hover:text-foreground">STAKE ACCOUNTS</summary>
                  <ul className="max-h-[360px] overflow-auto">
                    {oc.stake_accounts.map((s) => (
                      <li key={s.address} className="flex items-baseline gap-2 border-t border-border px-4 py-1.5 text-[12px]">
                        <ExtLink href={solscan(s.address)} className="font-mono">
                          {f.shortAddress(s.address)}
                        </ExtLink>
                        <span className="min-w-0 truncate text-[12px] text-dim">{s.voter ? (names[s.voter] ?? f.shortAddress(s.voter)) : s.status}</span>
                        <span className="ml-auto tabular-nums">{f.sol(s.sol)}</span>
                      </li>
                    ))}
                  </ul>
                </details>
              ) : null}
            </Panel>
          ) : null}
        </div>
      </div>

      <NewsPanel news={newsFor(r.coingecko_id, r.id, r.registry_id)} about={r.kind === "etf" ? "this fund" : "this company"} i={5} />
    </div>
  );
}
