import Link from "next/link";
import { CoverageBadge, CoverageBar, Change, ExtLink, Num, Sol, Stat, Usd, coverageLevel } from "@/components/ui";
import { type Row, onchainMeta, rows, solPrice, treasuryMeta } from "@/lib/data";
import * as f from "@/lib/format";

const th = "px-3 py-2 text-left text-xs font-medium uppercase tracking-wide text-muted-foreground";
const thNum = `${th} text-right`;
const td = "px-3 py-3 align-top";
const tdNum = `${td} text-right`;

function NameCell({ r }: { r: Row }) {
  return (
    <td className={td}>
      <Link href={`/entity/${r.id}`} className="font-medium hover:underline">
        {r.name}
      </Link>
      <div className="text-xs text-muted-foreground">
        {[r.ticker, r.issuer, r.country].filter(Boolean).join(" · ")}
      </div>
    </td>
  );
}

function DisclosedCell({ r }: { r: Row }) {
  if (!r.disclosed) return <td className={`${tdNum} text-muted-foreground`}>Not sourced yet</td>;
  return (
    <td className={tdNum}>
      <Sol n={r.disclosed.sol} />
      <div className="text-xs text-muted-foreground">
        {r.disclosed.source_url ? <ExtLink href={r.disclosed.source_url}>{f.day(r.disclosed.as_of)}</ExtLink> : f.day(r.disclosed.as_of)}
      </div>
    </td>
  );
}

export default function Home() {
  const all = rows();
  const etfs = all.filter((r) => r.kind === "etf").sort((a, b) => (b.disclosed?.sol ?? b.onchain_sol ?? 0) - (a.disclosed?.sol ?? a.onchain_sol ?? 0));
  const companies = all.filter((r) => r.kind === "company").sort((a, b) => (b.disclosed?.sol ?? 0) - (a.disclosed?.sol ?? 0));
  const price = solPrice();
  const chain = onchainMeta();
  const cg = treasuryMeta();

  const disclosedTotal = all.reduce((a, r) => a + (r.disclosed?.sol ?? 0), 0);
  const withBoth = all.filter((r) => r.disclosed && r.onchain_sol !== null);
  const verifiedFunds = withBoth.filter((r) => coverageLevel(r.coverage) === "verified").length;
  const onchainTotal = all.reduce((a, r) => a + (r.onchain_sol ?? 0), 0);

  return (
    <div className="space-y-10">
      <section className="max-w-3xl">
        <h1 className="text-3xl font-semibold tracking-tight text-balance sm:text-4xl">How much of the SOL they report can you see on Solana?</h1>
        <p className="mt-3 text-muted-foreground text-pretty">
          Public companies and ETFs disclose how much SOL they hold. This site checks those figures against the wallets and stake accounts that hold
          them on Solana, with every number linked to its source.
        </p>
      </section>

      <section className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4" aria-label="Summary">
        <Stat label="SOL disclosed" value={<Sol n={disclosedTotal} />} note={`${all.filter((r) => r.disclosed).length} companies and funds`} />
        <Stat label="SOL seen on-chain" value={<Sol n={onchainTotal} />} note={`In attributed wallets, slot ${chain?.slot.toLocaleString("en-US") ?? "--"}`} />
        <Stat label="Funds verified on-chain" value={<Num value={verifiedFunds}>{`${verifiedFunds} of ${withBoth.length}`}</Num>} note="98% or more of disclosed SOL found" />
        <Stat label="SOL price" value={<Usd n={price?.usd} mode="detailed" />} note={<>Data by CoinGecko API, {f.day(price?.day)}</>} />
      </section>

      <section aria-labelledby="etfs">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2 id="etfs" className="text-xl font-semibold tracking-tight">ETFs and ETPs</h2>
          <p className="text-sm text-muted-foreground">Disclosed by the issuer, checked against the fund&apos;s wallets and stake accounts.</p>
        </div>
        <div className="mt-3 overflow-x-auto rounded-lg border border-border">
          <table className="w-full min-w-[760px] text-sm">
            <thead className="border-b border-border bg-muted/50">
              <tr>
                <th className={th}>Fund</th>
                <th className={thNum}>Disclosed SOL</th>
                <th className={thNum}>On-chain SOL</th>
                <th className={thNum}>Coverage</th>
                <th className={thNum}>Staked</th>
                <th className={th}>Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {etfs.map((r) => (
                <tr key={r.id}>
                  <NameCell r={r} />
                  <DisclosedCell r={r} />
                  <td className={tdNum}>{r.onchain_sol === null ? <span className="text-muted-foreground">No wallets yet</span> : <Sol n={r.onchain_sol} />}</td>
                  <td className={tdNum}>
                    <CoverageBar coverage={r.coverage} />
                  </td>
                  <td className={tdNum}>
                    <Num value={r.staked_share}>{f.pct(r.staked_share, { decimals: 0 })}</Num>
                  </td>
                  <td className={td}>
                    <CoverageBadge coverage={r.coverage} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section aria-labelledby="companies">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2 id="companies" className="text-xl font-semibold tracking-tight">Treasury companies</h2>
          <p className="text-sm text-muted-foreground">
            Holdings and purchases from company filings. Data by CoinGecko API, updated {f.day(cg?.fetched_at)}.
          </p>
        </div>
        <div className="mt-3 overflow-x-auto rounded-lg border border-border">
          <table className="w-full min-w-[860px] text-sm">
            <thead className="border-b border-border bg-muted/50">
              <tr>
                <th className={th}>Company</th>
                <th className={thNum}>SOL held</th>
                <th className={thNum}>Value</th>
                <th className={thNum}>Avg cost</th>
                <th className={thNum}>Price vs cost</th>
                <th className={thNum}>mNAV</th>
                <th className={th}>On-chain</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {companies.map((r) => (
                <tr key={r.id}>
                  <NameCell r={r} />
                  <DisclosedCell r={r} />
                  <td className={tdNum}>
                    <Usd n={r.value_usd} />
                  </td>
                  <td className={tdNum}>
                    <Usd n={r.avg_cost_usd} mode="detailed" />
                    {r.cost_basis_estimated ? <div className="text-xs text-muted-foreground">estimated</div> : null}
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
        <p className="mt-2 text-xs text-muted-foreground">
          Estimated cost: CoinGecko reports no cost basis, so each purchase is valued at its reported price or at that day&apos;s SOL price.
        </p>
      </section>
    </div>
  );
}
