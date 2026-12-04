import type { Metadata } from "next";
import Link from "next/link";
import { Constellation } from "@/components/overview/constellation";
import { Panel } from "@/components/terminal/panel";
import { ExtLink, TERMS, Term, solscan } from "@/components/ui";
import { constellation, insights, validators as validatorFile } from "@/lib/data";
import { validatorLabel } from "@/lib/feed-data";
import * as f from "@/lib/format";

export const metadata: Metadata = {
  title: "Staking",
  description: "Which validators the SOL funds stake with, how concentrated that stake is, and how many keys control it. Read on Solana.",
};

const th = "h-9 px-3 text-left text-xs font-medium text-muted-foreground whitespace-nowrap";
const thNum = `${th} text-right`;
const td = "px-3 py-2 align-top";
const tdNum = `${td} text-right tabular-nums whitespace-nowrap`;
const tr = "border-b border-border transition-colors duration-150 hover:bg-muted/50";

export default function Staking() {
  const { validators, custody, fetched_at } = insights();
  const network = validatorFile()?.network_active_stake_sol ?? null;
  const trackedStake = validators.reduce((a, v) => a + v.tracked_sol, 0);
  const top3 = validators.slice(0, 3).reduce((a, v) => a + v.tracked_sol, 0);
  const named = validators.filter((v) => v.name).length;
  const unnamedStake = validators.filter((v) => !v.name).reduce((a, v) => a + v.tracked_sol, 0);
  const maxStake = validators[0]?.tracked_sol ?? 1;
  const share = (n: number) => (trackedStake ? n / trackedStake : null);

  return (
    <div className="space-y-14 pb-8">
      <header className="max-w-4xl pt-2 lg:pt-6">
        <h1 className="font-serif text-[30px] leading-[1.1] font-medium text-balance sm:text-[2.5rem]">
          <span className="text-partial">{f.pct(share(top3), { decimals: 0 })}</span> of the SOL funds&apos; stake sits with three validators.
        </h1>
        <p className="mt-5 max-w-3xl text-base leading-relaxed text-muted-foreground">
          The funds we trace stake {f.sol(trackedStake)} SOL across {validators.length} validators, {f.pct(network ? trackedStake / network : null, { decimals: 2 })} of all SOL
          staked. {named} of them publish a name on-chain; {f.sol(unnamedStake)} SOL sits with validators that publish none, most of which run almost only on one
          fund&apos;s stake. Active delegations read on Solana, {f.day(fetched_at)}.
        </p>
      </header>

      <Panel title="Funds and the validators they stake with" meta="Each line is a fund's active stake at a validator">
        <div className="relative mt-4 h-[360px] sm:h-[460px]">
          <Constellation data={constellation()} />
        </div>
      </Panel>

      <Panel title="Where the funds stake" meta={`${validators.length} validators, Solana mainnet`}>
        {validators.length === 0 ? (
          <p className="px-3 py-3 text-xs text-muted-foreground">No delegations found yet for the tracked funds.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[820px] text-sm">
              <thead>
                <tr className="border-b border-border">
                  <th className={th}>Validator</th>
                  <th className={th}>Funds</th>
                  <th className={thNum}>Fund stake</th>
                  <th className={thNum}>Of funds&apos; stake</th>
                  <th className={thNum}>Validator stake</th>
                  <th className={thNum}>
                    <Term note={TERMS.commission} align="right">
                      Commission
                    </Term>
                  </th>
                </tr>
              </thead>
              <tbody>
                {validators.map((v) => {
                  return (
                    <tr key={v.vote} className={tr}>
                      <td className={td}>
                        <div className="text-foreground">
                          {validatorLabel(v)}
                          {v.name_source === "label" && v.label_source ? (
                            <ExtLink href={v.label_source} className="ml-1.5 text-xs text-muted-foreground">
                              source
                            </ExtLink>
                          ) : null}
                        </div>
                        <ExtLink href={solscan(v.vote)} className="text-xs text-muted-foreground">
                          {f.shortAddress(v.vote)}
                        </ExtLink>
                        {!v.name ? <div className="text-xs text-dim">No name published on-chain</div> : null}
                      </td>
                      <td className={td}>
                        <ul className="flex max-w-[280px] flex-wrap gap-x-3 gap-y-0.5">
                          {[...v.entities]
                            .sort((a, b) => b.sol - a.sol)
                            .map((e) => (
                              <li key={e.id} className="whitespace-nowrap">
                                <Link href={`/entity/${e.id}`} className="font-semibold hover:underline">
                                  {e.name}
                                </Link>{" "}
                                <span className="text-muted-foreground tabular-nums">{f.sol(e.sol)}</span>
                              </li>
                            ))}
                        </ul>
                      </td>
                      <td className={tdNum}>
                        {f.sol(v.tracked_sol)}
                        <div className="mt-1 ml-auto h-0.5 w-24 bg-border">
                          <div className="ml-auto h-full bg-muted-foreground" style={{ width: `${Math.max(2, (v.tracked_sol / maxStake) * 100)}%` }} />
                        </div>
                      </td>
                      <td className={tdNum}>{f.pct(share(v.tracked_sol))}</td>
                      <td className={tdNum}>
                        {f.sol(v.validator_stake_sol)}
                        {v.tracked_share !== null && <div className="text-xs text-dim">{f.pct(v.tracked_share, { decimals: 0 })} from these funds</div>}
                      </td>
                      <td className={tdNum}>{v.commission === null ? "--" : `${v.commission}%`}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
        <p className="mt-3 max-w-3xl text-xs text-muted-foreground">
          Names come from each validator&apos;s own on-chain validator info. A validator that publishes none is described by what we know: when one fund holds most of its stake, it reads as that fund's dedicated validator. Commission is the rate set in the validator's vote account.
        </p>
      </Panel>

      <Panel title="Staking and control per fund" meta="A stake account is controlled by its withdraw authority">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[760px] text-sm">
            <thead>
              <tr className="border-b border-border">
                <th className={th}>Fund</th>
                <th className={thNum}>Found on Solana</th>
                <th className={thNum}>Staked</th>
                <th className={thNum}>Validators</th>
                <th className={thNum}>Top validator</th>
                <th className={thNum}>
                  <Term note={TERMS.keys}>Controlling keys</Term>
                </th>
                <th className={thNum}>
                  <Term note={TERMS.topKey} align="right">
                    Largest key
                  </Term>
                </th>
              </tr>
            </thead>
            <tbody>
              {custody.map((c) => (
                <tr key={c.id} className={tr}>
                  <td className={`${td} whitespace-nowrap`}>
                    <Link href={`/entity/${c.id}`} className="font-semibold hover:underline">
                      {c.ticker ?? c.name}
                    </Link>
                    {c.ticker ? <span className="ml-1.5 text-xs text-muted-foreground">{f.shortName(c.name, "etf")}</span> : null}
                  </td>
                  <td className={tdNum}>{f.solInt(c.onchain_sol)}</td>
                  <td className={tdNum}>{f.pct(c.staked_share)}</td>
                  <td className={tdNum}>{c.validator_count}</td>
                  <td className={tdNum}>{c.validator_count ? f.pct(c.top_validator_share) : "--"}</td>
                  <td className={tdNum}>{c.controlling_keys}</td>
                  <td className={tdNum}>{f.pct(c.largest_key_share)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="mt-3 max-w-3xl text-xs text-muted-foreground">
          Few controlling keys is normal for a custodian and says nothing about how the keys are secured. Only attributed wallets are counted; see the{" "}
          <Link href="/methodology" className="underline">
            methodology
          </Link>
          .
        </p>
      </Panel>
    </div>
  );
}
