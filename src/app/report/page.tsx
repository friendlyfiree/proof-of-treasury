import type { Metadata } from "next";
import Link from "next/link";
import { ExtLink, Num, Sol, SolChange, Usd } from "@/components/ui";
import { type SeriesChange, weeklyReport } from "@/lib/data";
import * as f from "@/lib/format";
import { CgCredit } from "@/components/cg";

export const metadata: Metadata = {
  title: "Weekly report",
  description: "The last seven days of SOL treasuries and SOL ETFs: disclosed holdings, what can be verified on Solana, purchases and staking.",
};

const th = "px-3 py-2 text-left text-xs font-medium uppercase tracking-wide text-muted-foreground";
const thNum = `${th} text-right`;
const td = "px-3 py-2 align-top";
const tdNum = `${td} text-right`;

function ChangeTable({ rows, caption }: { rows: SeriesChange[]; caption: string }) {
  return (
    <div className="overflow-x-auto rounded-lg border border-border">
      <table className="w-full min-w-[520px] text-sm">
        <caption className="sr-only">{caption}</caption>
        <thead className="border-b border-border bg-muted/50">
          <tr>
            <th className={th}>Fund</th>
            <th className={thNum}>A week ago</th>
            <th className={thNum}>Now</th>
            <th className={thNum}>Change</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-border">
          {rows.map((x) => (
            <tr key={x.id}>
              <td className={td}>
                <Link href={`/entity/${x.id}`} className="hover:underline">
                  {x.name}
                </Link>
              </td>
              <td className={tdNum}>
                <Sol n={x.start} mode="detailed" />
              </td>
              <td className={tdNum}>
                <Sol n={x.end} mode="detailed" />
              </td>
              <td className={tdNum}>
                <SolChange n={x.change} />
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export default function Report() {
  const r = weeklyReport();
  const priceChange = r.price_start && r.price_end ? r.price_end / r.price_start - 1 : null;
  const weeklyReady = r.history_since !== null && r.history_since <= r.start;
  const bought = r.purchases.filter((p) => p.sol > 0).reduce((a, p) => a + p.sol, 0);
  const sold = -r.purchases.filter((p) => p.sol < 0).reduce((a, p) => a + p.sol, 0);
  const missing = r.partial.reduce((a, p) => a + p.missing_sol, 0) + r.no_wallets.reduce((a, p) => a + p.disclosed_sol, 0);

  return (
    <article className="max-w-3xl space-y-8">
      <header>
        <p className="text-sm text-muted-foreground">Weekly report</p>
        <h1 className="mt-1 text-3xl font-semibold tracking-tight text-balance">
          {f.day(r.period_start)} to {f.day(r.end)}
        </h1>
        <p className="mt-3 text-muted-foreground text-pretty">
          Generated from the data in this site&apos;s repository. Every figure links to the page it comes from.
        </p>
      </header>

      <section aria-labelledby="summary" className="space-y-3">
        <h2 id="summary" className="text-xl font-semibold tracking-tight">Summary</h2>
        <ul className="list-disc space-y-2 pl-5 text-pretty">
          <li>
            Companies and funds disclose <Sol n={r.disclosed_total} /> SOL in total. <Sol n={r.onchain_total} /> SOL sits in wallets attributed on
            Solana.
          </li>
          <li>
            {r.verified.length} of {r.verified.length + r.partial.length} funds with both figures are verified on-chain (98% or more found):{" "}
            {r.verified.map((v, i) => (
              <span key={v.id}>
                {i ? ", " : ""}
                <Link href={`/entity/${v.id}`} className="underline">
                  {v.name}
                </Link>{" "}
                <Num value={v.coverage}>{f.pct(v.coverage)}</Num>
              </span>
            ))}
            .
          </li>
          <li>
            About <Sol n={missing} /> disclosed SOL is not yet verified on-chain, mostly because custody wallets have not been attributed yet. This is a
            gap in the attribution, not a finding about any company or fund.
          </li>
          {r.top_validators.length ? (
            <li>
              Tracked funds stake <Sol n={r.tracked_stake_sol} /> SOL. The largest validators are{" "}
              {r.top_validators.map((v, i) => (
                <span key={v.name}>
                  {i ? (i === r.top_validators.length - 1 ? " and " : ", ") : ""}
                  {v.name} (<Num value={v.share}>{f.pct(v.share)}</Num>)
                </span>
              ))}
              . See <Link href="/insights" className="underline">insights</Link>.
            </li>
          ) : null}
          <li>
            SOL moved from <Usd n={r.price_start} mode="detailed" /> to <Usd n={r.price_end} mode="detailed" />
            {priceChange !== null ? (
              <>
                {" "}
                (<Num value={priceChange}>{f.pct(priceChange, { signed: true })}</Num>)
              </>
            ) : null}
            . <CgCredit />.
          </li>
        </ul>
      </section>

      <section aria-labelledby="purchases" className="space-y-3">
        <h2 id="purchases" className="text-xl font-semibold tracking-tight">Treasury company activity</h2>
        {r.purchases.length ? (
          <>
            <p className="text-pretty">
              {r.purchases.length} filings changed a company&apos;s SOL holdings: <Sol n={bought} /> SOL added
              {sold ? (
                <>
                  , <Sol n={sold} /> SOL reduced
                </>
              ) : null}
              .
            </p>
            <div className="overflow-x-auto rounded-lg border border-border">
              <table className="w-full min-w-[520px] text-sm">
                <thead className="border-b border-border bg-muted/50">
                  <tr>
                    <th className={th}>Day</th>
                    <th className={th}>Company</th>
                    <th className={thNum}>SOL</th>
                    <th className={thNum}>USD</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {r.purchases.map((p) => (
                    <tr key={`${p.id}-${p.day}-${p.sol}`}>
                      <td className={td}>{p.source_url ? <ExtLink href={p.source_url}>{f.day(p.day)}</ExtLink> : f.day(p.day)}</td>
                      <td className={td}>
                        <Link href={`/entity/${p.id}`} className="hover:underline">
                          {p.name}
                        </Link>
                      </td>
                      <td className={tdNum}>
                        <SolChange n={p.sol} />
                      </td>
                      <td className={tdNum}>
                        <Usd n={p.usd} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <p className="text-xs text-muted-foreground"><CgCredit />, linked to each filing.</p>
          </>
        ) : (
          <p className="text-muted-foreground">No treasury company reported a change in SOL holdings this week. <CgCredit />.</p>
        )}
      </section>

      <section aria-labelledby="funds" className="space-y-3">
        <h2 id="funds" className="text-xl font-semibold tracking-tight">ETF holdings and on-chain balances</h2>
        {!weeklyReady ? (
          <p className="rounded-lg border border-border p-4 text-sm text-muted-foreground text-pretty">
            Daily recording started on {f.day(r.history_since)}, so week-on-week changes appear from {f.day(r.weekly_from)}. Until then the
            tables show the latest figures only.
          </p>
        ) : null}
        <h3 className="font-medium">Disclosed by issuers</h3>
        <ChangeTable rows={r.disclosed_changes} caption="Disclosed SOL per ETF, a week ago and now" />
        <h3 className="font-medium">Seen on Solana</h3>
        <ChangeTable rows={r.onchain_changes} caption="On-chain SOL per fund, a week ago and now" />
      </section>

      {r.no_wallets.length ? (
        <section aria-labelledby="gaps" className="space-y-3">
          <h2 id="gaps" className="text-xl font-semibold tracking-tight">Not yet verified on-chain</h2>
          <p className="text-pretty">
            No wallets are attributed yet for{" "}
            {r.no_wallets.slice(0, 5).map((n, i) => (
              <span key={n.id}>
                {i ? ", " : ""}
                <Link href={`/entity/${n.id}`} className="underline">
                  {n.name}
                </Link>{" "}
                (<Sol n={n.disclosed_sol} /> SOL disclosed)
              </span>
            ))}
            {r.no_wallets.length > 5 ? ` and ${r.no_wallets.length - 5} more` : ""}.
          </p>
        </section>
      ) : null}
    </article>
  );
}
