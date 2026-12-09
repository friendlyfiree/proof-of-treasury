import Link from "next/link";
import { Logo } from "@/components/logo";
import { rowLogo } from "@/lib/logos";
import { Panel } from "@/components/terminal/panel";
import { type PanelTab, TabbedPanel } from "@/components/terminal/tabbed-panel";
import { chainHolders, chainTab } from "@/components/chain/chain-holdings";
import {
  Change,
  CoverageBadge,
  ExtLink,
  Num,
  Sol,
  SolChange,
  Usd,
} from "@/components/ui";
import { type Row, latestPurchases, rows, solPrice, walletCredit } from "@/lib/data";
import { SOL_ONCHAIN } from "@/lib/sources";
import * as f from "@/lib/format";
import { OLD_NOTE } from "@/lib/status";
import { CgChecks } from "@/components/treasury/cg-checks";

const th =
  "h-7 px-2.5 text-left text-[12px] font-medium uppercase tracking-[0.12em] text-muted-foreground whitespace-nowrap";
const thNum = `${th} text-right`;
const td = "px-2.5 py-1.5 align-middle whitespace-nowrap";
const tdNum = `${td} text-right tabular-nums`;
const tr = "border-t border-border transition-colors hover:bg-muted/60";

function Name({ r }: { r: Row }) {
  return (
    <td className={td}>
      <Link
        href={`/entity/${r.id}`}
        className="group flex items-center gap-2.5"
      >
        <Logo src={rowLogo(r)} name={r.name} size={16} />
        <span className="w-12 shrink-0 font-semibold text-accent">
          {r.ticker ?? "--"}
        </span>
        <span className="max-w-[120px] truncate text-foreground group-hover:underline min-[1600px]:max-w-[190px] min-[1800px]:max-w-[260px]" title={r.name}>
          {r.name}
        </span>
      </Link>
    </td>
  );
}

function AsOf({ r }: { r: Row }) {
  if (!r.disclosed) return <td className={`${td} text-dim`}>--</td>;
  const d = f.day(r.disclosed.as_of).toUpperCase();
  return (
    <td className={`${td} text-muted-foreground`}>
      {r.disclosed.source_url ? (
        <ExtLink href={r.disclosed.source_url}>{d}</ExtLink>
      ) : (
        d
      )}
      {r.old ? (
        <span title={OLD_NOTE} className="ml-1.5 border border-accent/40 px-1 text-[12px] font-semibold tracking-wider text-accent">
          OLD
        </span>
      ) : null}
    </td>
  );
}

/** SOL treasury companies: disclosed holdings next to what we can see on Solana, and their latest filings. */
export function SolCompanies() {
  const companies = rows()
    .filter((r) => r.kind === "company")
    .sort((a, b) => (b.disclosed?.sol ?? 0) - (a.disclosed?.sol ?? 0));
  const buys = latestPurchases(30); // 9 on narrow screens; on wide ones the list fills the row and scrolls
  // companies and governments on their own chains, as the next tabs of the same box
  const more = (
    [
      ["treasury_company", "Other chains"],
      ["government", "Governments"],
    ] as const
  ).flatMap(([kind, name]): PanelTab[] => {
    const t = chainTab(kind);
    return t
      ? [
          {
            ...t,
            label: (
              <>
                {name} <span className="tabular-nums">{chainHolders(kind)}</span>
              </>
            ),
          },
        ]
      : [];
  });

  return (
    <div className="grid grid-cols-1 gap-3 xl:grid-cols-12">
      <TabbedPanel
        label="Holders checked on-chain"
        className="xl:col-span-8"
        i={2}
        tabs={[
          {
            id: "trsy",
            code: "TRSY",
            label: (
              <>
                SOL companies <span className="tabular-nums">{companies.length}</span>
              </>
            ),
            title: "SOL treasury companies on Solana",
            meta: "Holdings and purchases from filings",
            credit: walletCredit(),
            source: ["cg-treasury-coin", "cg-transactions", ...SOL_ONCHAIN],
            body: <SolTable companies={companies} />,
          },
          ...more,
        ]}
      />
      <FilingsPanel buys={buys} />
    </div>
  );
}

/** The SOL companies, disclosed against what we can see on Solana. */
function SolTable({ companies }: { companies: Row[] }) {
  const price = solPrice();
  return (
    <>
        {/* on wide screens the companies scroll under their column heads, and the filings beside them take the same height */}
        <div className="overflow-x-auto xl:max-h-[520px] xl:overflow-y-auto">
          <table className="w-full text-[12px]">
            <thead className="xl:sticky xl:top-0 xl:z-[1] xl:bg-card">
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
                    {r.cost_basis_estimated ? (
                      <span
                        className="ml-1 text-dim"
                        title="Estimated from purchases"
                      >
                        e
                      </span>
                    ) : null}
                  </td>
                  <td className={tdNum}>
                    <Change
                      r={
                        r.avg_cost_usd && price
                          ? price.usd / r.avg_cost_usd - 1
                          : null
                      }
                    />
                  </td>
                  <td className={tdNum}>
                    <Num value={r.m_nav}>{f.ratio(r.m_nav)}</Num>
                  </td>
                  <td className={td}>
                    <CoverageBadge status={r.status} short unit="SOL" />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="border-t border-border px-3 py-2 font-sans text-[12px] text-dim">
          e = estimated: Coingecko reports no cost basis, so each purchase is
          valued at its reported price or that day&apos;s SOL price.
          {price ? (
            <>
              {" "}
              mNAV is Coingecko&apos;s, taken with the SOL price on {f.day(price.at)}{" "}
              at {price.at.slice(11, 16)} UTC: the market value of a company&apos;s
              shares over the value of its crypto.
            </>
          ) : null}
        </p>
    </>
  );
}

/** The newest company filings, beside the holders. */
function FilingsPanel({ buys }: { buys: ReturnType<typeof latestPurchases> }) {
  return (
      <Panel
        code="FILE"
        title="Latest treasury filings"
        meta="Company filings, newest first"
        credit="cg"
        source={["cg-transactions", "cg-market-chart"]}
        className="xl:col-span-4"
        bodyClassName="flex flex-col"
        i={3}
      >
        <div className="xl:relative xl:min-h-80 xl:flex-1">
        <ul className="max-xl:[&>li:nth-child(n+10)]:hidden xl:absolute xl:inset-0 xl:overflow-y-auto">
          {buys.map((b, i) => (
            <li
              key={`${b.id}-${b.day}-${i}`}
              className="border-t border-border px-3 py-2 first:border-t-0 hover:bg-muted/60"
            >
              <div className="flex items-baseline justify-between gap-3 text-[12px]">
                <Link
                  href={`/entity/${b.id}`}
                  className="min-w-0 truncate hover:underline"
                >
                  <span className="font-semibold text-accent">
                    {b.ticker ?? "--"}
                  </span>{" "}
                  <span className="text-foreground">{b.name}</span>
                </Link>
                <SolChange n={b.holding_net_change} />
              </div>
              <div className="mt-0.5 flex items-baseline justify-between gap-3 text-[12px] text-muted-foreground">
                <span className="tabular-nums">
                  {f.day(b.day).toUpperCase()}
                  {b.value_usd ? <> &middot; {f.usd(b.value_usd)}</> : null}
                </span>
                {b.source_url ? (
                  <ExtLink href={b.source_url}>FILING</ExtLink>
                ) : null}
              </div>
            </li>
          ))}
        </ul>
        </div>
        <CgChecks />
      </Panel>
  );
}
