import Link from "next/link";
import { CgCredit } from "@/components/cg";
import { Logo } from "@/components/logo";
import { Panel } from "@/components/terminal/panel";
import { Change, CoverageBadge, ExtLink, SolChange, TERMS, Term } from "@/components/ui";
import { latestPurchases, rows, solPrice } from "@/lib/data";
import * as f from "@/lib/format";
import { logoOf, rowLogo } from "@/lib/logos";

const th = "h-9 px-3 text-left text-xs font-medium text-muted-foreground whitespace-nowrap";
const thNum = `${th} text-right`;
const td = "px-3 py-2 align-middle whitespace-nowrap";
const tdNum = `${td} text-right tabular-nums`;
const tr = "border-b border-border transition-colors duration-150 hover:bg-muted/50";

/** SOL treasury companies: what they report next to what we can see on Solana, and their latest filings. */
export function SolCompanies() {
  const companies = rows()
    .filter((r) => r.kind === "company")
    .sort((a, b) => (b.disclosed?.sol ?? 0) - (a.disclosed?.sol ?? 0));
  const price = solPrice();
  const buys = latestPurchases(8);

  return (
    <div className="space-y-14">
      <Panel id="trsy" title="SOL treasury companies on Solana" meta={<>Holdings and purchases from filings: <CgCredit /></>}>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-border">
                <th className={th}>Company</th>
                <th className={thNum}>Reported, SOL</th>
                <th className={th}>As of</th>
                <th className={thNum}>Value</th>
                <th className={thNum}>Average cost</th>
                <th className={thNum}>Price vs cost</th>
                <th className={thNum}>
                  <Term note={TERMS.mnav}>mNAV</Term>
                </th>
                <th className={th}>Found on Solana</th>
              </tr>
            </thead>
            <tbody>
              {companies.map((r) => (
                <tr key={r.id} className={tr}>
                  <td className={td}>
                    <Link href={`/entity/${r.id}`} className="group flex items-center gap-2.5">
                      <Logo src={rowLogo(r)} name={r.name} size={16} />
                      <span className="w-16 shrink-0 font-semibold group-hover:underline">{r.ticker ?? "--"}</span>
                      <span className="max-w-[240px] truncate text-muted-foreground">{r.name}</span>
                    </Link>
                  </td>
                  <td className={tdNum}>{f.solInt(r.disclosed?.sol)}</td>
                  <td className={`${td} text-muted-foreground`}>
                    {r.disclosed?.source_url ? <ExtLink href={r.disclosed.source_url}>{f.day(r.disclosed.as_of)}</ExtLink> : f.day(r.disclosed?.as_of)}
                  </td>
                  <td className={tdNum}>{f.usd(r.value_usd)}</td>
                  <td className={tdNum}>
                    {f.usd(r.avg_cost_usd, "detailed")}
                    {r.cost_basis_estimated ? (
                      <span className="ml-1 text-dim" title="Estimated from purchases">
                        e
                      </span>
                    ) : (
                      <span className="ml-1 opacity-0" aria-hidden="true">
                        e
                      </span>
                    )}
                  </td>
                  <td className={tdNum}>
                    <Change r={r.avg_cost_usd && price ? price.usd / r.avg_cost_usd - 1 : null} />
                  </td>
                  <td className={`${tdNum} ${r.m_nav !== null && r.m_nav < 1 ? "text-negative" : ""}`}>{f.ratio(r.m_nav)}</td>
                  <td className={td}>
                    {r.onchain_sol !== null && r.coverage !== null ? (
                      <span className="flex items-center gap-2 tabular-nums">
                        {f.pct(r.coverage)} <CoverageBadge coverage={r.coverage} />
                      </span>
                    ) : (
                      <CoverageBadge coverage={null} />
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="mt-3 max-w-3xl text-xs text-muted-foreground">
          e: estimated. CoinGecko reports no cost basis for the company, so each reported purchase is valued at its own price or that day&apos;s SOL price. Price vs cost uses the
          SOL price of {f.day(price?.day)}.
        </p>
      </Panel>

      <Panel title="Latest treasury filings" meta={<CgCredit />}>
        <ul>
          {buys.map((b, i) => (
            <li key={`${b.id}-${b.day}-${i}`} className="grid grid-cols-[6.5rem_minmax(0,1fr)_auto] items-baseline gap-x-4 border-b border-border py-2 text-sm sm:grid-cols-[7rem_minmax(0,1fr)_9rem_6rem_4rem]">
              <span className="text-muted-foreground tabular-nums">{f.day(b.day)}</span>
              <Link href={`/entity/${b.id}`} className="group flex min-w-0 items-center gap-2">
                <Logo src={logoOf({ id: b.id, name: b.name, kind: "treasury_company" })} name={b.name} size={16} />
                <span className="font-semibold group-hover:underline">{b.ticker ?? "--"}</span>
                <span className="truncate text-muted-foreground">{b.name}</span>
              </Link>
              <span className="text-right">
                <SolChange n={b.holding_net_change} />
              </span>
              <span className="hidden text-right text-muted-foreground tabular-nums sm:block">{b.value_usd ? f.usd(b.value_usd) : "--"}</span>
              <span className="hidden text-right sm:block">{b.source_url ? <ExtLink href={b.source_url}>Filing</ExtLink> : null}</span>
            </li>
          ))}
        </ul>
      </Panel>
    </div>
  );
}
