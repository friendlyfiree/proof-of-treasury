import type { Metadata } from "next";
import Link from "next/link";
import { ExtLink, Num, Sol, Stat, solscan } from "@/components/ui";
import { insights, validators as validatorFile } from "@/lib/data";
import * as f from "@/lib/format";

export const metadata: Metadata = {
  title: "Insights | Proof of Treasury",
  description: "Which validators the SOL funds stake with, how much of their SOL is staked, and how many keys control it.",
};

const th = "px-3 py-2 text-left text-xs font-medium uppercase tracking-wide text-muted-foreground";
const thNum = `${th} text-right`;
const td = "px-3 py-3 align-top";
const tdNum = `${td} text-right`;

export default function Insights() {
  const { validators, custody, fetched_at } = insights();
  const network = validatorFile()?.network_active_stake_sol ?? null;
  const trackedStake = validators.reduce((a, v) => a + v.tracked_sol, 0);
  const top3 = validators.slice(0, 3).reduce((a, v) => a + v.tracked_sol, 0);
  const named = validators.filter((v) => v.name).length;

  return (
    <div className="space-y-10">
      <section className="max-w-3xl">
        <h1 className="text-3xl font-semibold tracking-tight text-balance">Insights</h1>
        <p className="mt-3 text-muted-foreground text-pretty">
          What the on-chain data says about the funds as a group: which validators they stake with, how much of their SOL earns staking rewards, and how
          many keys control it. Only funds with attributed wallets are included.
        </p>
      </section>

      <section className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4" aria-label="Summary">
        <Stat label="Staked by tracked funds" value={<Sol n={trackedStake} />} note={`Across ${validators.length} validators`} />
        <Stat
          label="Share of the top 3 validators"
          value={<Num value={trackedStake ? top3 / trackedStake : null}>{f.pct(trackedStake ? top3 / trackedStake : null)}</Num>}
          note="Of all SOL the tracked funds stake"
        />
        <Stat
          label="Share of network stake"
          value={<Num value={network ? trackedStake / network : null}>{f.pct(network ? trackedStake / network : null)}</Num>}
          note={<>Of <Sol n={network} /> SOL actively staked on Solana</>}
        />
        <Stat label="Validators with a public name" value={<Num value={named}>{`${named} of ${validators.length}`}</Num>} note="Self-published on-chain" />
      </section>

      <section aria-labelledby="validators">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2 id="validators" className="text-xl font-semibold tracking-tight">Validator concentration</h2>
          <p className="text-sm text-muted-foreground">Active delegations only, as of {f.day(fetched_at)}.</p>
        </div>
        {validators.length === 0 ? (
          <p className="mt-3 rounded-lg border border-border p-4 text-sm text-muted-foreground">No delegations found yet for the tracked funds.</p>
        ) : (
          <div className="mt-3 overflow-x-auto rounded-lg border border-border">
            <table className="w-full min-w-[760px] text-sm">
              <thead className="border-b border-border bg-muted/50">
                <tr>
                  <th className={th}>Validator</th>
                  <th className={th}>Funds</th>
                  <th className={thNum}>Fund stake</th>
                  <th className={thNum}>Share of funds&apos; stake</th>
                  <th className={thNum}>Validator stake</th>
                  <th className={thNum}>Commission</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {validators.map((v) => (
                  <tr key={v.vote}>
                    <td className={td}>
                      <div className="font-medium">{v.name ?? "No public name"}</div>
                      <ExtLink href={solscan(v.vote)} className="font-mono text-xs text-muted-foreground">
                        {f.shortAddress(v.vote)}
                      </ExtLink>
                    </td>
                    <td className={td}>
                      <ul className="space-y-0.5">
                        {v.entities
                          .sort((a, b) => b.sol - a.sol)
                          .map((e) => (
                            <li key={e.id}>
                              <Link href={`/entity/${e.id}`} className="hover:underline">
                                {e.name}
                              </Link>{" "}
                              <span className="text-muted-foreground">
                                <Sol n={e.sol} />
                              </span>
                            </li>
                          ))}
                      </ul>
                    </td>
                    <td className={tdNum}>
                      <Sol n={v.tracked_sol} />
                    </td>
                    <td className={tdNum}>
                      <Num value={v.tracked_sol / trackedStake}>{f.pct(v.tracked_sol / trackedStake)}</Num>
                    </td>
                    <td className={tdNum}>
                      <Sol n={v.validator_stake_sol} />
                      {v.tracked_share !== null && (
                        <div className="text-xs text-muted-foreground">{f.pct(v.tracked_share)} from these funds</div>
                      )}
                    </td>
                    <td className={tdNum}>
                      <Num value={v.commission}>{v.commission === null ? "--" : `${v.commission}%`}</Num>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <section aria-labelledby="custody">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2 id="custody" className="text-xl font-semibold tracking-tight">Staking and control per fund</h2>
          <p className="text-sm text-muted-foreground">A stake account is controlled by its withdraw authority, a wallet by its own key.</p>
        </div>
        <div className="mt-3 overflow-x-auto rounded-lg border border-border">
          <table className="w-full min-w-[760px] text-sm">
            <thead className="border-b border-border bg-muted/50">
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
            <tbody className="divide-y divide-border">
              {custody.map((c) => (
                <tr key={c.id}>
                  <td className={td}>
                    <Link href={`/entity/${c.id}`} className="font-medium hover:underline">
                      {c.name}
                    </Link>
                    {c.ticker && <div className="text-xs text-muted-foreground">{c.ticker}</div>}
                  </td>
                  <td className={tdNum}>
                    <Sol n={c.onchain_sol} />
                  </td>
                  <td className={tdNum}>
                    <Num value={c.staked_share}>{f.pct(c.staked_share)}</Num>
                  </td>
                  <td className={tdNum}>
                    <Num value={c.validator_count}>{c.validator_count}</Num>
                  </td>
                  <td className={tdNum}>
                    <Num value={c.validator_count ? c.top_validator_share : null}>{c.validator_count ? f.pct(c.top_validator_share) : "--"}</Num>
                  </td>
                  <td className={tdNum}>
                    <Num value={c.controlling_keys}>{c.controlling_keys}</Num>
                  </td>
                  <td className={tdNum}>
                    <Num value={c.largest_key_share}>{f.pct(c.largest_key_share)}</Num>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="mt-3 text-sm text-muted-foreground text-pretty">
          Few controlling keys is normal for a custodian and says nothing about how the keys are secured. These figures describe only the wallets
          attributed so far; see the <Link href="/methodology" className="underline">methodology</Link>.
        </p>
      </section>
    </div>
  );
}
