import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { HoldingChart } from "@/components/holding-chart";
import { Change, CoverageBadge, CoverageBar, ExtLink, Num, Sol, SolChange, Stat, Usd, solscan } from "@/components/ui";
import { company, onchainEntity, registryEntity, row, rows, flows, solPrice, validators } from "@/lib/data";
import * as f from "@/lib/format";
import { WatchStar } from "@/components/wallet/watchlist";
import { CgCredit } from "@/components/cg";

export const dynamicParams = false;

export function generateStaticParams() {
  return rows().map((r) => ({ id: r.id }));
}

type Props = { params: Promise<{ id: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const r = row((await params).id);
  return { title: r ? `${r.name}${r.ticker ? ` (${r.ticker})` : ""}` : "Not found" };
}

const th = "px-3 py-2 text-left text-xs font-medium uppercase tracking-wide text-muted-foreground";
const thNum = `${th} text-right`;
const td = "px-3 py-2 align-top";
const tdNum = `${td} text-right`;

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
  if (!r) notFound();
  const price = solPrice();
  const c = r.coingecko_id ? company(r.coingecko_id) : null;
  const oc = r.registry_id ? onchainEntity(r.registry_id) : null;
  const names = Object.fromEntries(Object.entries(validators()?.validators ?? {}).map(([vote, v]) => [vote, v.name]).filter((e): e is [string, string] => !!e[1]));
  const reg = r.registry_id ? registryEntity(r.registry_id) : null;
  const fl = flows(r);
  const ts = (d: string) => Date.parse(`${d}T00:00:00Z`);
  const chainSeries: [number, number][] = fl.filter((x) => x.onchain_sol !== null).map((x) => [ts(x.day), x.onchain_sol!] as [number, number]).reverse();
  const disclosedSeries: [number, number][] = fl.filter((x) => x.disclosed_sol !== null).map((x) => [ts(x.day), x.disclosed_sol!] as [number, number]).reverse();
  const evidence = new Map(reg?.wallets.map((w) => [w.address, w]) ?? []);

  return (
    <div className="space-y-10">
      <div>
        <Link href="/terminal" className="text-sm text-muted-foreground hover:text-foreground">
          &larr; All companies and funds
        </Link>
        <div className="mt-3 flex flex-wrap items-center gap-3">
          <h1 className="text-3xl font-semibold tracking-tight">{r.name}</h1>
          <CoverageBadge coverage={r.coverage} />
          <WatchStar id={r.id} label />
        </div>
        <p className="mt-1 text-muted-foreground">{[r.ticker, r.issuer, r.country, r.kind === "etf" ? "ETF / ETP" : "Treasury company"].filter(Boolean).join(" · ")}</p>
      </div>

      <section className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4" aria-label="Summary">
        <Stat
          label="Disclosed SOL"
          value={<Sol n={r.disclosed?.sol} mode="detailed" />}
          note={
            r.disclosed ? (
              <>
                {r.disclosed.source_label}, {r.disclosed.source_url ? <ExtLink href={r.disclosed.source_url}>{f.day(r.disclosed.as_of)}</ExtLink> : f.day(r.disclosed.as_of)}
              </>
            ) : (
              "Not sourced yet"
            )
          }
        />
        <Stat
          label="SOL seen on-chain"
          value={<Sol n={r.onchain_sol} mode="detailed" />}
          note={oc ? `Slot ${oc.slot.toLocaleString("en-US")}, ${f.day(oc.fetched_at)}` : "No wallets attributed yet"}
        />
        <Stat label="Coverage" value={<CoverageBar coverage={r.coverage} />} note="On-chain SOL / disclosed SOL" />
        {r.kind === "company" ? (
          <Stat
            label="Price vs average cost"
            value={<Change r={r.avg_cost_usd && price ? price.usd / r.avg_cost_usd - 1 : null} />}
            note={
              <>
                Avg cost <Usd n={r.avg_cost_usd} mode="detailed" />
                {r.cost_basis_estimated ? " (estimated)" : ""}, mNAV <Num value={r.m_nav}>{f.ratio(r.m_nav)}</Num>
              </>
            }
          />
        ) : (
          <Stat label="Staked" value={<Num value={r.staked_share}>{f.pct(r.staked_share)}</Num>} note="Share of on-chain SOL in active stake" />
        )}
      </section>

      {r.coverage !== null && r.coverage < 0.98 ? (
        <p className="rounded-lg border border-border bg-partial-bg p-4 text-sm">
          About <Sol n={(r.disclosed?.sol ?? 0) - (r.onchain_sol ?? 0)} /> of the disclosed SOL is not yet verified on-chain. This usually means some
          custody wallets have not been attributed yet. It is not a finding about the {r.kind === "etf" ? "fund" : "company"}.
        </p>
      ) : null}

      {c ? (
        <section aria-labelledby="purchases" className="space-y-4">
          <h2 id="purchases" className="text-xl font-semibold tracking-tight">
            Holdings and purchases
          </h2>
          <HoldingChart points={c.holding_chart.holdings} onchain={chainSeries} label="Disclosed: company filings, data provided by CoinGecko. On-chain: attributed wallets, daily." />
          <div className="overflow-x-auto rounded-lg border border-border">
            <table className="w-full min-w-[640px] text-sm">
              <thead className="border-b border-border bg-muted/50">
                <tr>
                  <th className={th}>Date</th>
                  <th className={th}>Type</th>
                  <th className={thNum}>Change (SOL)</th>
                  <th className={thNum}>Balance (SOL)</th>
                  <th className={thNum}>Value</th>
                  <th className={th}>Source</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {[...c.transactions].reverse().map((t, i) => (
                  <tr key={`${t.day}-${i}`}>
                    <td className={td}>{f.day(t.day)}</td>
                    <td className={td}>{t.type}</td>
                    <td className={tdNum}>
                      <Sol n={t.holding_net_change} mode="detailed" />
                    </td>
                    <td className={tdNum}>
                      <Sol n={t.holding_balance} mode="detailed" />
                    </td>
                    <td className={tdNum}>
                      <Usd n={t.value_usd} />
                      {t.value_usd_source === "computed_sol_daily_price" ? <div className="text-xs text-muted-foreground">at day&apos;s SOL price</div> : null}
                    </td>
                    <td className={td}>{t.source_url ? <ExtLink href={t.source_url}>Filing</ExtLink> : "--"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="text-xs text-muted-foreground"><CgCredit />. Each row links to the filing or press release it comes from.</p>
        </section>
      ) : null}

      {oc ? (
        <section aria-labelledby="onchain" className="space-y-4">
          <h2 id="onchain" className="text-xl font-semibold tracking-tight">
            On Solana
          </h2>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <Stat label="In wallets" value={<Sol n={oc.wallet_sol} />} />
            <Stat label="In stake accounts" value={<Sol n={oc.stake_sol} />} note={`${oc.stake_account_count} accounts, ${oc.stake_accounts_via_authority} found through withdraw authority`} />
            <Stat label="In liquid staking tokens" value={<Sol n={oc.lst_sol} />} note="Valued at the CoinGecko price ratio to SOL" />
          </div>

          {oc.validators.length ? (
            <div>
              <h3 className="font-medium">Validators</h3>
              <ul className="mt-2 divide-y divide-border rounded-lg border border-border text-sm">
                {oc.validators.slice(0, 10).map((v) => (
                  <li key={v.voter} className="flex items-center justify-between gap-3 px-3 py-2">
                    <span>
                      {names[v.voter] && <span className="mr-2 font-medium">{names[v.voter]}</span>}
                      <ExtLink href={solscan(v.voter)} className="font-mono text-muted-foreground">
                        {f.shortAddress(v.voter)}
                      </ExtLink>
                    </span>
                    <span>
                      <Sol n={v.delegated_sol} /> SOL, <Num value={v.delegated_sol / (oc.active_stake_sol || 1)}>{f.pct(v.delegated_sol / (oc.active_stake_sol || 1))}</Num>
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          ) : null}

          <details className="rounded-lg border border-border">
            <summary className="cursor-pointer px-3 py-3 font-medium">Attributed addresses ({oc.wallets.length})</summary>
            <div className="overflow-x-auto border-t border-border">
              <table className="w-full min-w-[640px] text-sm">
                <thead className="bg-muted/50">
                  <tr>
                    <th className={th}>Address</th>
                    <th className={th}>Type</th>
                    <th className={thNum}>SOL</th>
                    <th className={th}>Evidence</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {oc.wallets.map((w) => {
                    const ev = evidence.get(w.address);
                    return (
                      <tr key={w.address}>
                        <td className={td}>
                          <ExtLink href={solscan(w.address)} className="font-mono">
                            {f.shortAddress(w.address)}
                          </ExtLink>
                        </td>
                        <td className={td}>{KIND_LABEL[w.kind] ?? w.kind}</td>
                        <td className={tdNum}>
                          <Sol n={w.sol} />
                        </td>
                        <td className={`${td} text-muted-foreground`}>
                          {ev ? (
                            <>
                              {ev.label_status === "manual_verified" ? "Analyst verified" : "Found by heuristic"}, confidence {f.pct(ev.confidence, { decimals: 0 })}
                              {ev.evidence.map((e, i) => (
                                <div key={i} className="text-xs">
                                  {e.url ? <ExtLink href={e.url}>{e.description}</ExtLink> : e.description}
                                </div>
                              ))}
                            </>
                          ) : (
                            "--"
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </details>

          {oc.stake_accounts.length ? (
            <details className="rounded-lg border border-border">
              <summary className="cursor-pointer px-3 py-3 font-medium">Stake accounts ({oc.stake_accounts.length})</summary>
              <div className="overflow-x-auto border-t border-border">
                <table className="w-full min-w-[640px] text-sm">
                  <thead className="bg-muted/50">
                    <tr>
                      <th className={th}>Stake account</th>
                      <th className={thNum}>SOL</th>
                      <th className={th}>Status</th>
                      <th className={th}>Validator</th>
                      <th className={th}>Found through</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {oc.stake_accounts.map((s) => (
                      <tr key={s.address}>
                        <td className={td}>
                          <ExtLink href={solscan(s.address)} className="font-mono">
                            {f.shortAddress(s.address)}
                          </ExtLink>
                        </td>
                        <td className={tdNum}>
                          <Sol n={s.sol} />
                        </td>
                        <td className={td}>{s.status}</td>
                        <td className={td}>{s.voter ? (names[s.voter] ?? <span className="font-mono">{f.shortAddress(s.voter)}</span>) : "--"}</td>
                        <td className={td}>{s.found_via === "registry" ? "Attributed directly" : "Withdraw authority"}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </details>
          ) : null}
        </section>
      ) : (
        <section className="rounded-lg border border-border p-4 text-sm text-muted-foreground">
          No wallets are attributed to this {r.kind === "etf" ? "fund" : "company"} yet, so its holdings are not yet verified on-chain.
        </section>
      )}

      {fl.length ? (
        <section aria-labelledby="flows" className="space-y-3">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h2 id="flows" className="text-xl font-semibold tracking-tight">Daily flows</h2>
            <p className="text-sm text-muted-foreground">Change in SOL from one recorded day to the next.</p>
          </div>
          {!c ? <HoldingChart points={disclosedSeries} onchain={chainSeries} label="Disclosed: issuer figure. On-chain: attributed wallets, daily." /> : null}
          <div className="overflow-x-auto rounded-lg border border-border">
            <table className="w-full min-w-[560px] text-sm">
              <thead className="border-b border-border bg-muted/50">
                <tr>
                  <th className={th}>Day</th>
                  <th className={thNum}>Disclosed SOL</th>
                  <th className={thNum}>Change</th>
                  <th className={thNum}>On-chain SOL</th>
                  <th className={thNum}>Change</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {fl.slice(0, 60).map((x) => (
                  <tr key={x.day}>
                    <td className={td}>{f.day(x.day)}</td>
                    <td className={tdNum}>
                      <Sol n={x.disclosed_sol} mode="detailed" />
                    </td>
                    <td className={tdNum}>
                      <SolChange n={x.disclosed_change} />
                    </td>
                    <td className={tdNum}>
                      <Sol n={x.onchain_sol} mode="detailed" />
                    </td>
                    <td className={tdNum}>
                      <SolChange n={x.onchain_change} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {fl.every((x) => x.disclosed_change === null && x.onchain_change === null) ? (
            <p className="text-sm text-muted-foreground">
              The first snapshot was recorded on {f.day(fl[fl.length - 1].day)}. Changes appear once the daily job has recorded a second day for each figure.
            </p>
          ) : null}
        </section>
      ) : null}
    </div>
  );
}
