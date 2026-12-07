import type { Metadata } from "next";
import Link from "next/link";
import { Logo } from "@/components/logo";
import { BlockTape, type TapeValidator } from "@/components/staking/block-tape";
import { BlocksCell } from "@/components/staking/blocks-cell";
import { Panel } from "@/components/terminal/panel";
import { ExtLink, solscan } from "@/components/ui";
import { insights, onchainEntity, rewards, solPrice, validators as validatorFile } from "@/lib/data";
import * as f from "@/lib/format";
import { flagLogo } from "@/lib/logos";
import { type SourceId, dataSource } from "@/lib/sources";

export const metadata: Metadata = {
  title: "Validators",
  description: "Which validators the SOL funds stake with, how much of their SOL is staked, and how many keys control it.",
};

const th = "h-7 px-3 text-left text-[12px] font-medium uppercase tracking-[0.12em] text-muted-foreground whitespace-nowrap";
const thNum = `${th} text-right`;
const td = "px-3 py-2 align-top";
const tdNum = `${td} text-right tabular-nums whitespace-nowrap`;
const tr = "border-t border-border transition-colors hover:bg-muted/60";

export default function Validators() {
  const { validators, custody, fetched_at } = insights();
  const network = validatorFile()?.network_active_stake_sol ?? null;
  const trackedStake = validators.reduce((a, v) => a + v.tracked_sol, 0);
  const top3 = validators.slice(0, 3).reduce((a, v) => a + v.tracked_sol, 0);
  const named = validators.filter((v) => v.name).length;
  const unnamedStake = validators.filter((v) => !v.name).reduce((a, v) => a + v.tracked_sol, 0);
  const maxStake = validators[0]?.tracked_sol ?? 1;
  const share = (n: number) => (trackedStake ? n / trackedStake : null);

  // staking income in the last completed epoch, per holder: earners first, then those whose SOL earns no inflation rewards
  const rwd = rewards()?.epochs[0] ?? null;
  const price = solPrice()?.usd ?? null;
  // the commission its validators keep, weighted by its active stake: rewards are paid after it, so it sets the rate
  const fees = validatorFile()?.validators ?? {};
  const commission = (id: string) => {
    let stake = 0;
    let kept = 0;
    for (const a of onchainEntity(id)?.stake_accounts ?? []) {
      const c = a.status === "active" && a.voter ? fees[a.voter]?.commission : undefined;
      if (c === undefined) continue;
      stake += a.sol;
      kept += a.sol * c;
    }
    return stake ? kept / stake : null;
  };
  const earned = rwd
    ? custody
        .map((c) => ({ c, h: rwd.holders[c.id] ?? null, lst: (onchainEntity(c.id)?.lst_sol ?? 0) > 0, fee: commission(c.id) }))
        .sort((a, b) => (b.h?.sol ?? 0) - (a.h?.sol ?? 0))
    : [];
  const paidSol = earned.reduce((a, x) => a + (x.h?.sol ?? 0), 0);
  const paidStake = earned.reduce((a, x) => a + (x.h?.stake ?? 0), 0);
  const total = { sol: paidSol, stake: paidStake, rate: rwd && paidStake ? (paidSol / paidStake) * ((365.25 * 86_400) / rwd.seconds) : null };

  // the validators as block makers: node identity, country and the funds staked there, for BLK and VAL
  const meta = validatorFile()?.validators ?? {};
  const flag = (vote: string) => {
    const code = meta[vote]?.country;
    return code ? { code, file: flagLogo(code) } : null;
  };
  const tape: TapeValidator[] = validators.flatMap((v) => {
    const identity = meta[v.vote]?.identity;
    if (!identity) return [];
    const funds = [...v.entities].sort((a, b) => b.sol - a.sol).map((e) => ({ id: e.id, name: e.name, logo: e.logo, sol: e.sol }));
    return [{ identity, vote: v.vote, name: v.name, logo: v.logo, flag: flag(v.vote), funds }];
  });
  // the tracked stake by the country its validator's node runs in
  const region = new Intl.DisplayNames(["en"], { type: "region" });
  const byCountry = [
    ...validators.reduce((m, v) => m.set(meta[v.vote]?.country ?? null, (m.get(meta[v.vote]?.country ?? null) ?? 0) + v.tracked_sol), new Map<string | null, number>()),
  ].sort((a, b) => b[1] - a[1]);

  const kpis = [
    { l: "Staked by funds and companies", s: ["rpc-program-accounts", "registry"] as SourceId[], v: `${f.sol(trackedStake)} SOL`, note: `across ${validators.length} validators` },
    { l: "Top 3 validators", s: ["rpc-program-accounts", "rpc-vote-accounts"] as SourceId[], v: f.pct(share(top3)), note: "of the funds' stake" },
    { l: "Share of Solana", s: ["rpc-vote-accounts"] as SourceId[], v: f.pct(network ? trackedStake / network : null, { decimals: 2 }), note: `of ${f.sol(network)} SOL staked` },
    { l: "Public name", s: ["rpc-program-accounts"] as SourceId[], v: `${named} of ${validators.length}`, note: "self-published on-chain" },
    { l: "At unnamed validators", s: ["rpc-program-accounts"] as SourceId[], v: `${f.sol(unnamedStake)} SOL`, note: `${f.pct(share(unnamedStake))} of the funds' stake`, tone: unnamedStake ? "text-partial" : "" },
  ];

  return (
    <div className="space-y-3">
      <header className="border border-border bg-card">
        <div className="flex flex-wrap items-baseline gap-x-4 gap-y-1 border-b border-border px-4 py-3">
          <h1 className="font-sans text-[20px] font-medium tracking-tight">Validators</h1>
          <p className="font-sans text-[12px] text-muted-foreground">Who the SOL funds stake with, read on Solana. Active delegations as of {f.day(fetched_at)}.</p>
        </div>
        <dl className="grid grid-cols-2 divide-border sm:grid-cols-5 sm:divide-x">
          {kpis.map((k) => (
            <div key={k.l} data-source={dataSource(k.s)} data-source-at="title" className="min-w-0 px-4 py-2.5">
              <dt className="text-[12px] uppercase tracking-[0.16em] text-muted-foreground">{k.l}</dt>
              <dd className={`mt-1 text-[20px] tabular-nums ${k.tone ?? ""}`}>{k.v}</dd>
              <dd className="text-[12px] text-dim">{k.note}</dd>
            </div>
          ))}
        </dl>
      </header>

      <Panel id="blk" code="BLK" title="Blocks made by the funds' validators" meta="Slots from Solana mainnet, leaders from the epoch's leader schedule" source={["rpc-leaders", "rpc-blocks", "rpc-block-production", "rpc-epoch", "ws-slot"]} i={1} className="relative z-10">
        <BlockTape validators={tape} />
        <p className="border-t border-border px-3 py-2 font-sans text-[12px] text-dim">
          Each cell is a leader window: four slots in which one validator makes the blocks. Amber cells belong to validators the funds stake with, with the
          funds staked there; a gray mark is any other validator. Under each amber cell, one mark per slot: its block made, or skipped in red. The counters
          come from getBlockProduction and refresh every minute.
        </p>
      </Panel>

      <Panel code="VAL" title="Where the funds stake" meta={`${validators.length} validators, Solana mainnet`} source={["rpc-vote-accounts", "rpc-program-accounts", "rpc-cluster-nodes", "dbip"]} i={1}>
        {byCountry.length ? (
          <p className="flex flex-wrap items-center gap-x-4 gap-y-1 border-b border-border px-3 py-2 font-sans text-[12px] text-muted-foreground">
            <span>Stake by the country its node runs in</span>
            {byCountry.map(([code, sol]) => {
              const file = code ? flagLogo(code) : null;
              return (
                <span key={code ?? "none"} className="inline-flex items-center gap-1.5 text-foreground">
                  {file ? (
                    // eslint-disable-next-line @next/next/no-img-element -- 64 px PNG
                    <img data-src={file} alt="" width={14} height={10} className="h-[10px] w-[14px] rounded-[1px] object-cover" />
                  ) : null}
                  {code ? region.of(code.toUpperCase()) : "Not placed"}
                  <span className="tabular-nums text-muted-foreground">{f.pct(share(sol), { decimals: 0 })}</span>
                </span>
              );
            })}
            <ExtLink href="https://db-ip.com" className="ml-auto text-[12px]">
              IP Geolocation by DB-IP
            </ExtLink>
          </p>
        ) : null}
        {validators.length === 0 ? (
          <p className="px-3 py-3 text-[12px] text-muted-foreground">No delegations found yet for the tracked funds.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[920px] text-[12px]">
              <thead>
                <tr>
                  <th className={th}>Validator</th>
                  <th className={th}>Funds</th>
                  <th className={thNum}>Fund stake</th>
                  <th className={thNum}>Share</th>
                  <th className={thNum}>Validator stake</th>
                  <th className={thNum}>Comm.</th>
                  <th className={thNum}>Blocks this epoch</th>
                </tr>
              </thead>
              <tbody>
                {validators.map((v) => {
                  const top = [...v.entities].sort((a, b) => b.sol - a.sol)[0];
                  const fl = flag(v.vote);
                  const mostlyFunds = !v.name && v.tracked_share !== null && v.tracked_share >= 0.5 && top;
                  return (
                    <tr key={v.vote} className={tr}>
                      <td className={td}>
                        <div className="flex items-start gap-2.5">
                          {v.name ? <Logo src={v.logo} name={v.name} size={18} className="mt-0.5" /> : <span aria-hidden="true" className="w-[18px] shrink-0" />}
                          <div className="min-w-0">
                            <div className={v.name ? "font-sans text-[13px] text-foreground" : "font-sans text-[13px] text-muted-foreground"}>
                              {v.name ?? "No public name"}
                              {fl ? (
                                <span className="ml-1.5 inline-flex items-center gap-1 align-middle text-[12px] uppercase tracking-wider text-muted-foreground" title={`Node in ${fl.code.toUpperCase()}, from its gossip address`}>
                                  {fl.file ? (
                                    // eslint-disable-next-line @next/next/no-img-element -- 64 px PNG
                                    <img data-src={fl.file} alt="" width={14} height={10} className="h-[10px] w-[14px] rounded-[1px] object-cover" />
                                  ) : null}
                                  {fl.code}
                                </span>
                              ) : null}
                              {v.name_source === "label" && v.label_source ? (
                                <ExtLink href={v.label_source} className="ml-1.5 text-[12px] tracking-wider">
                                  LABEL
                                </ExtLink>
                              ) : null}
                            </div>
                            <ExtLink href={solscan(v.vote)} className="text-[12px] text-muted-foreground">
                              {f.shortAddress(v.vote)}
                            </ExtLink>
                            {mostlyFunds ? (
                              <div className="mt-0.5 text-[12px] text-partial">
                                {f.pct(v.tracked_share, { decimals: 0 })} of its stake is from {v.entities.length > 2 ? "these funds" : v.entities.map((e) => e.name).join(" and ")}
                              </div>
                            ) : null}
                          </div>
                        </div>
                      </td>
                      <td className={td}>
                        <ul className="flex max-w-[280px] flex-wrap gap-x-3 gap-y-0.5">
                          {[...v.entities]
                            .sort((a, b) => b.sol - a.sol)
                            .map((e) => (
                              <li key={e.id} className="whitespace-nowrap">
                                <Link href={`/entity/${e.id}`} className="font-semibold text-accent hover:underline">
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
                          <div className="ml-auto h-full bg-accent" style={{ width: `${Math.max(2, (v.tracked_sol / maxStake) * 100)}%` }} />
                        </div>
                      </td>
                      <td className={tdNum}>{f.pct(share(v.tracked_sol))}</td>
                      <td className={tdNum}>
                        {f.sol(v.validator_stake_sol)}
                        {v.tracked_share !== null && <div className="text-[12px] text-dim">{f.pct(v.tracked_share, { decimals: 0 })} from these funds</div>}
                      </td>
                      <td className={tdNum}>{v.commission === null ? "--" : `${v.commission}%`}</td>
                      <td className={tdNum}>
                        <BlocksCell identity={meta[v.vote]?.identity ?? null} />
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
        <p className="border-t border-border px-3 py-2 font-sans text-[12px] text-dim">
          Names come from each validator&apos;s own on-chain validator info. A validator that publishes none stays unnamed here; most of these run almost only on one
          fund&apos;s stake.
        </p>
      </Panel>

      {rwd ? (
        <Panel id="rwd" code="RWD" title="Staking income, last epoch" meta={`Epoch ${rwd.epoch}, from ${f.day(rwd.start)}, ${Math.round(rwd.seconds / 3600)} h long`} credit="cg" source={["rpc-rewards", "rpc-epoch", "cg-simple-price"]} i={2}>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[680px] text-[12px]">
              <thead>
                <tr>
                  <th className={th}>Holder</th>
                  <th className={thNum}>SOL earned</th>
                  <th className={thNum}>USD</th>
                  <th className={thNum}>Rate a year</th>
                  <th className={thNum}>Comm.</th>
                  <th className={thNum}>Stake paid on</th>
                </tr>
              </thead>
              <tbody>
                {earned.map(({ c, h, lst, fee }) => (
                  <tr key={c.id} className={tr}>
                    <td className={`${td} whitespace-nowrap`}>
                      <Link href={`/entity/${c.id}`} className="group/n inline-flex items-center gap-2">
                        <Logo src={c.logo} name={c.name} size={16} />
                        <span className="font-semibold text-accent group-hover/n:underline">{c.ticker ?? c.name}</span>
                        {c.ticker ? <span className="text-[12px] text-muted-foreground">{f.shortName(c.name, "etf")}</span> : null}
                      </Link>
                    </td>
                    {h?.paid ? (
                      <>
                        <td className={tdNum}>+{f.sol(h.sol, "detailed")}</td>
                        <td className={tdNum}>{price ? f.usd(h.sol * price) : "--"}</td>
                        <td className={tdNum}>{f.pct(h.rate, { decimals: 2 })}</td>
                        <td className={tdNum}>{fee === null ? "--" : `${Math.round(fee * 10) / 10}%`}</td>
                        <td className={tdNum}>{f.sol(h.stake)}</td>
                      </>
                    ) : (
                      <td colSpan={5} className={`${td} text-right text-muted-foreground`}>
                        {lst ? "Staked through liquid staking tokens, whose rewards show in their price" : "Not staked"}
                      </td>
                    )}
                  </tr>
                ))}
                <tr className="border-t border-border-strong">
                  <td className={`${td} font-medium`}>Total</td>
                  <td className={tdNum}>+{f.sol(total.sol, "detailed")}</td>
                  <td className={tdNum}>{price ? f.usd(total.sol * price) : "--"}</td>
                  <td className={tdNum}>{f.pct(total.rate, { decimals: 2 })}</td>
                  <td className={tdNum} />
                  <td className={tdNum}>{f.sol(total.stake)}</td>
                </tr>
              </tbody>
            </table>
          </div>
          <p className="border-t border-border px-3 py-2 font-sans text-[12px] text-dim">
            Inflation rewards Solana paid to each holder&apos;s stake accounts for the epoch, read with getInflationReward; MEV tips are not included. The
            rate a year is simple: the reward on the stake it was paid on, scaled to a year by the epoch&apos;s own length. Comm. is the share of rewards its validators keep, as read now and weighted by its active
            stake; with how many votes those validators land, it sets the rate. USD at the Coingecko price.
          </p>
        </Panel>
      ) : null}

      <Panel code="CTRL" title="Staking and control per fund" meta="A stake account is controlled by its withdraw authority" source={["rpc-program-accounts", "registry"]} i={2}>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[760px] text-[12px]">
            <thead>
              <tr>
                <th className={th}>Fund</th>
                <th className={thNum}>On-chain SOL</th>
                <th className={thNum}>Staked</th>
                <th className={thNum}>Validators</th>
                <th className={thNum}>Top validator</th>
                <th className={thNum}>Controlling keys</th>
                <th className={thNum}>Largest key</th>
              </tr>
            </thead>
            <tbody>
              {custody.map((c) => (
                <tr key={c.id} className={tr}>
                  <td className={`${td} whitespace-nowrap`}>
                    <Link href={`/entity/${c.id}`} className="group/n inline-flex items-center gap-2">
                      <Logo src={c.logo} name={c.name} size={16} />
                      <span className="font-semibold text-accent group-hover/n:underline">{c.ticker ?? c.name}</span>
                      {c.ticker ? <span className="text-[12px] text-muted-foreground">{f.shortName(c.name, "etf")}</span> : null}
                    </Link>
                  </td>
                  <td className={tdNum}>{f.sol(c.onchain_sol)}</td>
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
        <p className="border-t border-border px-3 py-2 font-sans text-[12px] text-dim">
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
