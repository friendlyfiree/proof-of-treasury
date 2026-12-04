import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { CgCredit } from "@/components/cg";
import { HoldingChart } from "@/components/holding-chart";
import { PurchaseHistory } from "@/components/mnav/purchase-history";
import { Kpi, Panel } from "@/components/terminal/panel";
import { CoverageBadge, ExtLink, SolChange, TERMS, Term, solscan } from "@/components/ui";

const part = (x: number | null) => (x === null ? "--" : String(Math.round(x * 100)));
import { ChainHolderPage, CoinTable } from "@/components/entity/chain-holder";
import { Logo } from "@/components/logo";
import { rowLogo } from "@/lib/logos";
import { chainHolder, chainHolderIds } from "@/lib/holder";
import { company, flows, flowsData, insights, mnavData, onchainEntity, registryEntity, row, rows, solPrice } from "@/lib/data";
import { validatorLabel } from "@/lib/feed-data";
import * as f from "@/lib/format";
import { type Prices, riskLevel, simulate } from "@/lib/mnav";

export const dynamicParams = false;

export function generateStaticParams() {
  return [...new Set([...rows().map((r) => r.id), ...chainHolderIds()])].map((id) => ({ id }));
}

type Props = { params: Promise<{ id: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const id = (await params).id;
  const r = row(id) ?? chainHolder(id);
  if (!r) return { title: "Not found" };
  const title = `${r.name}${r.ticker ? ` (${r.ticker})` : ""}`;
  const sol = "disclosed" in r ? r : null;
  const description = sol
    ? `${r.name} reports ${sol.disclosed ? `${f.sol(sol.disclosed.sol)} SOL` : "no SOL figure yet"}; ${sol.onchain_sol === null ? "no addresses are attributed yet" : `${f.sol(sol.onchain_sol)} SOL sits at attributed addresses on Solana${sol.coverage !== null ? ` (${f.pct(sol.coverage)})` : ""}`}.`
    : `${r.name}: what it reports next to what its attributed addresses hold, chain by chain.`;
  return { title, description, openGraph: { siteName: "Proof of Treasury", type: "website", title, description } };
}

const th = "h-7 px-3 text-left text-xs font-medium text-muted-foreground whitespace-nowrap";
const thNum = `${th} text-right`;
const td = "px-3 py-1.5 whitespace-nowrap";
const tdNum = `${td} text-right tabular-nums`;

const KIND_LABEL: Record<string, string> = {
  wallet: "Wallet",
  stake_account: "Stake account",
  token_account: "Token account",
  program_owned: "Program account",
  not_found: "Closed or empty",
};

const FLOW_WORD = { IN: "In", OUT: "Out", STAKE: "Stake", UNSTAKE: "Unstake" } as const;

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
  const names: Record<string, string> = Object.fromEntries(insights().validators.map((v) => [v.vote, validatorLabel(v)]));
  const reg = r.registry_id ? registryEntity(r.registry_id) : null;
  const evidence = new Map(reg?.wallets.map((w) => [w.address, w]) ?? []);
  const fl = flows(r);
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

  // the research note: what the holder reports, where we find it, and the coverage
  const who = r.kind === "etf" ? (r.issuer ?? r.name) : r.name;
  const unit = r.kind === "etf" ? "fund" : "company";
  const nStake = oc?.stake_account_count ?? 0;
  const nWallets = oc?.wallets.filter((w) => w.kind === "wallet").length ?? 0;
  const plural = (n: number, w: string) => `${n.toLocaleString("en-US")} ${w}${n === 1 ? "" : "s"}`;
  const where = [nStake ? plural(nStake, "stake account") : null, nWallets ? plural(nWallets, "wallet") : null].filter(Boolean).join(" and ");
  const note = [
    r.disclosed ? `${who} reports ${f.sol(r.disclosed.sol)} SOL${r.kind === "etf" && r.ticker ? ` for ${r.ticker}` : ""}, as of ${f.day(r.disclosed.as_of)}.` : `We have no reported SOL figure for ${r.name} yet.`,
    oc ? `${f.sol(r.onchain_sol)} SOL sits in ${where || "addresses"} attributed to the ${unit}.` : `No addresses are attributed to the ${unit} yet.`,
    r.coverage !== null ? `Coverage: ${f.pct(r.coverage)}${r.coverage < 0.98 ? "; the rest is not yet attributed" : ""}.` : "",
  ].join(" ");

  return (
    <div className="space-y-14 pb-8">
      <header className="pt-2 lg:pt-4">
        <Link href={r.kind === "etf" ? "/etfs" : "/treasuries#trsy"} className="text-xs text-muted-foreground hover:text-foreground">
          &larr; {r.kind === "etf" ? "ETFs" : "Treasury companies"}
        </Link>
        <div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-3">
          <Logo src={rowLogo(r)} name={r.name} size={32} />
          <h1 className="font-serif text-[30px] leading-[1.1] font-medium sm:text-[2.5rem]">
            {r.ticker ? <span className="mr-3">{r.ticker}</span> : null}
            <span className="text-muted-foreground">{r.name}</span>
          </h1>
          <CoverageBadge coverage={r.coverage} size="md" />
        </div>
        <p className="mt-2 text-xs text-muted-foreground">{[r.kind === "etf" ? "ETF or ETP" : "Treasury company", r.issuer, r.country].filter(Boolean).join(" · ")}</p>
        <div className="mt-6 grid gap-x-16 gap-y-8 lg:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)]">
          <div>
            <p className="max-w-2xl font-serif text-xl leading-snug text-pretty">{note}</p>
            <div className="mt-6 flex flex-wrap items-center gap-3">
              {oc ? (
                <Link href={`/receipt/${r.id}`} className="inline-flex h-10 items-center bg-accent px-4 text-sm font-semibold text-accent-foreground transition-[filter] duration-150 hover:brightness-110">
                  Print proof receipt
                </Link>
              ) : null}
              {r.kind === "company" ? (
                <Link href={`/treasuries?sel=${r.id}`} className="inline-flex h-10 items-center border border-border-strong px-4 text-sm hover:border-foreground">
                  Stress test
                </Link>
              ) : null}
            </div>
          </div>
          <div className="rule">
            <Kpi
              label="Reported"
              value={r.disclosed ? `${f.solInt(r.disclosed.sol)} SOL` : "--"}
              note={r.disclosed ? (r.disclosed.source_url ? <ExtLink href={r.disclosed.source_url}>{r.kind === "etf" ? "Issuer page" : "Filing"}, {f.day(r.disclosed.as_of)}</ExtLink> : f.day(r.disclosed.as_of)) : "not sourced yet"}
            />
            <Kpi label="Found on Solana" value={oc ? `${f.solInt(r.onchain_sol)} SOL` : "--"} note={oc ? `read at slot ${oc.slot.toLocaleString("en-US")}` : "no addresses attributed yet"} />
            <Kpi label="Coverage" num={`cov:${r.id}`} value={f.pct(r.coverage)} tone={r.coverage === null ? "" : r.coverage >= 0.98 ? "text-verified" : "text-partial"} />
            {r.kind === "company" ? (
              <>
                <Kpi label="SOL price vs average cost" value={f.pct(vsCost, { signed: true, decimals: 0 })} tone={vsCost === null ? "" : vsCost >= 0 ? "text-positive" : "text-negative"} note={`average cost ${f.usd(r.avg_cost_usd, "detailed")}, ${r.cost_basis_estimated ? "estimated from purchases" : "CoinGecko cost basis"}`} />
                <Kpi
                  label={<Term note={TERMS.risk}>Risk score</Term>}
                  value={sim?.risk ?? "--"}
                  tone={sim?.risk == null ? "" : sim.risk >= 67 ? "text-negative" : sim.risk >= 34 ? "text-accent" : "text-positive"}
                  note={sim && sim.risk !== null ? `${riskLevel(sim.risk)?.toLowerCase()}: ${part(sim.riskParts.cost)} from cost, ${part(sim.riskParts.valuation)} from valuation, mNAV ${f.ratio(sim.mnav)}` : "no cost or mNAV"}
                />
              </>
            ) : (
              <>
                <Kpi label="Staked" value={f.pct(r.staked_share)} note="of the SOL found" />
                <Kpi label="Net flow, 30 days" value={net30 === null ? "--" : `${f.signed(net30, f.solInt)} SOL`} tone={net30 === null || net30 === 0 ? "" : net30 > 0 ? "text-positive" : "text-negative"} note={t30 ? plural(t30.count, "transaction") : undefined} />
              </>
            )}
          </div>
        </div>
      </header>

      <div className="grid grid-cols-1 gap-14 xl:grid-cols-12 xl:gap-10">
        <div className="space-y-14 xl:col-span-8">
          {other ? (
            <Panel title="On other chains" meta={`${f.usd(other.usd)} at ${other.addresses} more addresses`} i={0}>
              <CoinTable h={other} />
            </Panel>
          ) : null}
          <Panel title="Reported and found on-chain" meta={c ? <CgCredit /> : "Issuer figure and attributed addresses"}>
            {c ? (
              <HoldingChart points={c.holding_chart.holdings} onchain={chainSeries} label="Reported: company filings. Found: attributed addresses, daily." />
            ) : rebuilt.length > 2 ? (
              <HoldingChart
                points={disclosedSeries}
                onchain={rebuilt}
                label={`Reported: issuer figure. Found: rebuilt from today's balance and every transaction of 1 SOL or more over ${fd!.window_days} days; staking rewards not included.`}
              />
            ) : disclosedSeries.length || chainSeries.length ? (
              <HoldingChart points={disclosedSeries} onchain={chainSeries} label="Reported: issuer figure. Found: attributed addresses, daily." />
            ) : (
              <p className="px-4 py-3 text-muted-foreground">No series recorded yet.</p>
            )}
          </Panel>

          {r.kind === "company" && c ? (
            <Panel title="Every SOL purchase" meta={`${c.transactions.length} filings`} i={1}>
              <PurchaseHistory id={r.id} coin="solana" livePrice={price?.usd ?? null} heading={false} />
              <details className="border-t border-border">
                <summary className="cursor-pointer px-3 py-2 text-xs text-muted-foreground hover:text-foreground">All {c.transactions.length} filings</summary>
                <div className="max-h-[360px] overflow-auto">
                  <table className="w-full text-xs">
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
                          <td className={`${td} text-muted-foreground`}>{f.day(t.day)}</td>
                          <td className={tdNum}>
                            <SolChange n={t.holding_net_change} />
                          </td>
                          <td className={tdNum}>{f.sol(t.holding_balance)}</td>
                          <td className={tdNum}>
                            {f.usd(t.value_usd)}
                            {t.value_usd_source === "computed_sol_daily_price" ? "*" : t.value_usd_source === "computed_sol_daily_price_cg_off" ? <span title={`CoinGecko lists ${f.usd(t.coingecko_value_usd ?? null)}, over 2x off that day's SOL price, so it is valued at the day's price.`}>†</span> : ""}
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

          {tx.length || r.kind === "etf" ? (
            <Panel title="Transactions on Solana" meta={<Link href="/#flows" className="hover:text-foreground">All funds</Link>}>
              {t30 ? (
                <p className="py-3 text-sm text-muted-foreground">
                  Last 30 days: <span className="text-foreground tabular-nums">{f.solInt(t30.in)}</span> SOL in, <span className="text-foreground tabular-nums">{f.solInt(t30.out)}</span> SOL out,{" "}
                  <span className="text-foreground tabular-nums">{f.solInt(t30.staked)}</span> staked and <span className="text-foreground tabular-nums">{f.solInt(t30.unstaked)}</span> unstaked.
                </p>
              ) : null}
              {tx.length ? (
                <ul className="max-h-[300px] overflow-auto">
                  {tx.slice(0, 30).map((e) => (
                    <li key={`${e.sig}-${e.k}`} className="border-t border-border first:border-t-0 hover:bg-muted/60">
                      <a href={`https://solscan.io/tx/${e.sig}`} target="_blank" rel="noopener noreferrer" className="flex items-baseline gap-3 px-3 py-1.5 text-xs">
                        <span className="w-20 shrink-0 text-xs text-dim tabular-nums">{f.ago(now - e.t)}</span>
                        <span className={`w-16 shrink-0 text-xs ${e.k === "IN" ? "text-positive" : e.k === "OUT" ? "text-negative" : "text-link"}`}>{FLOW_WORD[e.k]}</span>
                        <span className="tabular-nums">{f.sol(e.s, "detailed")} SOL</span>
                        <span className="ml-auto truncate text-muted-foreground">{e.c ?? ""}</span>
                      </a>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="px-3 py-3 text-muted-foreground">No transactions of 1 SOL or more in the last 32 days.</p>
              )}
              <p className="mt-3 text-xs text-muted-foreground">Out means SOL left the addresses attributed to this fund: a redemption, or a move to an address not yet attributed.</p>
            </Panel>
          ) : null}

          {fl.length >= 3 ? (
            <Panel title="Daily snapshots" meta="Change from one recorded day to the next" i={3}>
              <div className="max-h-[320px] overflow-auto">
                <table className="w-full text-xs">
                  <thead className="sticky top-0 bg-panel-head">
                    <tr>
                      <th className={th}>Day</th>
                      <th className={thNum}>Reported</th>
                      <th className={thNum}>Change</th>
                      <th className={thNum}>On-chain</th>
                      <th className={thNum}>Change</th>
                    </tr>
                  </thead>
                  <tbody>
                    {fl.slice(0, 60).map((x) => (
                      <tr key={x.day} className="border-t border-border">
                        <td className={`${td} text-muted-foreground`}>{f.day(x.day)}</td>
                        <td className={tdNum}>{f.sol(x.disclosed_sol)}</td>
                        <td className={tdNum}>
                          <SolChange n={x.disclosed_change} />
                        </td>
                        <td className={tdNum}>{f.sol(x.onchain_sol)}</td>
                        <td className={tdNum}>
                          <SolChange n={x.onchain_change} />
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </Panel>
          ) : null}
        </div>

        <div className="space-y-14 xl:col-span-4">
          {oc ? (
            <Panel title="On Solana" meta={`slot ${oc.slot.toLocaleString("en-US")}`} i={2}>
              {[
                { l: "Stake accounts", v: oc.stake_sol, note: `${oc.stake_account_count} accounts` },
                { l: "Wallets", v: oc.wallet_sol, note: `${oc.wallets.filter((w) => w.kind === "wallet").length} wallets` },
                { l: "Liquid staking tokens", v: oc.lst_sol, note: `${[...new Set((oc.lst_holdings ?? []).map((t) => t.symbol))].join(", ")}, in SOL` },
              ].filter((x) => x.v > 0).map((x) => (
                <div key={x.l} className="flex items-baseline gap-3 border-t border-border px-4 py-2 first:border-t-0">
                  <span className="min-w-0 flex-1">
                    {x.l} <span className="text-xs text-dim">{x.note}</span>
                  </span>
                  <span className="tabular-nums">{f.sol(x.v)}</span>
                  <span className="w-12 text-right text-xs text-muted-foreground tabular-nums">{oc.total_sol ? f.pct(x.v / oc.total_sol, { decimals: 0 }) : ""}</span>
                </div>
              ))}
              <div className="border-t border-border px-4 py-2 text-xs">
                Staked <span className="tabular-nums">{f.pct(oc.staked_share)}</span>
                <span className="text-dim"> of on-chain SOL is in active stake</span>
                {oc.lst_sol > 0 && oc.total_sol ? (
                  <>
                    , <span className="tabular-nums">{f.pct(oc.lst_sol / oc.total_sol)}</span>
                    <span className="text-dim"> in liquid staking tokens, staked through their pool</span>
                  </>
                ) : null}
              </div>
            </Panel>
          ) : (
            <Panel title="On Solana" i={2}>
              <p className="px-4 py-3 font-sans text-xs text-muted-foreground">
                No wallets are attributed to this {r.kind === "etf" ? "fund" : "company"} yet, so its holdings are not yet verified on-chain.
              </p>
            </Panel>
          )}

          {oc?.validators.length ? (
            <Panel title="Validators" meta={`${oc.validators.length} validators`} i={3}>
              <ul>
                {oc.validators.slice(0, 10).map((v) => {
                  const share = v.delegated_sol / (oc.active_stake_sol || 1);
                  return (
                    <li key={v.voter} className="border-t border-border px-4 py-1.5 first:border-t-0">
                      <div className="flex items-baseline gap-2 text-xs">
                        <ExtLink href={solscan(v.voter)} className="min-w-0 flex-1 truncate">
                          {names[v.voter] ?? f.shortAddress(v.voter)}
                        </ExtLink>
                        <span className="tabular-nums">{f.sol(v.delegated_sol)}</span>
                        <span className="w-12 text-right text-muted-foreground tabular-nums">{f.pct(share, { decimals: 1 })}</span>
                      </div>
                      <div className="mt-1 h-0.5 bg-border">
                        <div className="h-full bg-muted-foreground" style={{ width: `${Math.min(100, share * 100)}%` }} />
                      </div>
                    </li>
                  );
                })}
              </ul>
            </Panel>
          ) : null}

          {oc ? (
            <Panel title="Attributed addresses" meta={`${oc.wallets.length} addresses, ${oc.stake_accounts.length} stake accounts`} i={4}>
              <details>
                <summary className="cursor-pointer px-4 py-2 text-xs text-muted-foreground hover:text-foreground">Addresses and evidence</summary>
                <ul className="max-h-[360px] overflow-auto">
                  {oc.wallets.map((w) => {
                    const ev = evidence.get(w.address);
                    return (
                      <li key={w.address} className="border-t border-border px-4 py-1.5 text-xs">
                        <div className="flex items-baseline gap-2">
                          <ExtLink href={solscan(w.address)} className="font-mono">
                            {f.shortAddress(w.address)}
                          </ExtLink>
                          <span className="text-xs text-dim">{KIND_LABEL[w.kind] ?? w.kind}</span>
                          <span className="ml-auto tabular-nums">{f.sol(w.sol)}</span>
                        </div>
                        {ev ? (
                          <p className="text-xs text-muted-foreground">
                            {ev.label_status === "manual_verified" ? "Analyst verified" : "Found by heuristic"}, {f.pct(ev.confidence, { decimals: 0 })}
                            {ev.evidence.slice(0, 2).map((e, i) => (
                              <span key={i}>
                                {", "}
                                {e.url ? <ExtLink href={e.url}>{e.description}</ExtLink> : e.description}
                              </span>
                            ))}
                          </p>
                        ) : null}
                      </li>
                    );
                  })}
                </ul>
              </details>
              {oc.stake_accounts.length ? (
                <details className="border-t border-border">
                  <summary className="cursor-pointer px-4 py-2 text-xs text-muted-foreground hover:text-foreground">Stake accounts</summary>
                  <ul className="max-h-[360px] overflow-auto">
                    {oc.stake_accounts.map((s) => (
                      <li key={s.address} className="flex items-baseline gap-2 border-t border-border px-4 py-1.5 text-xs">
                        <ExtLink href={solscan(s.address)} className="font-mono">
                          {f.shortAddress(s.address)}
                        </ExtLink>
                        <span className="min-w-0 truncate text-xs text-dim">{s.voter ? (names[s.voter] ?? f.shortAddress(s.voter)) : s.status}</span>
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
    </div>
  );
}
