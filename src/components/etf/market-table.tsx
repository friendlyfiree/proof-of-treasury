import Link from "next/link";
import { Logo } from "@/components/logo";
import { Kpi } from "@/components/terminal/panel";
import { ExtLink } from "@/components/ui";
import * as f from "@/lib/format";
import { logoOf } from "@/lib/logos";
import type { Market } from "@/lib/market";

const th = "h-7 px-2 text-left text-[12px] font-medium uppercase tracking-[0.12em] text-muted-foreground whitespace-nowrap";
const thNum = `${th} text-right`;
const td = "px-2 py-1.5 align-middle whitespace-nowrap";
const tdNum = `${td} text-right tabular-nums`;
const tone = (n: number | null | undefined) => (n === null || n === undefined || n === 0 ? "" : n > 0 ? "text-positive" : "text-negative");
const signed = (s: string, n: number) => (n > 0 ? `+${s}` : s);
const day = (d: string | null) => (d ? f.day(d).replace(/ \d{4}$/, "") : "--");

/**
 * The US spot SOL ETFs on the market: closing share price and its change (Alpha Vantage), premium to NAV, the day's net
 * flow, net assets and value traded (SoSoValue), and the flow in SOL at Coingecko's price of the close.
 */
export function MarketTable({ m }: { m: Market }) {
  const t = m.total;
  return (
    <>
      <div className="grid grid-cols-2 gap-px border-b border-border bg-border sm:grid-cols-4 [&>*]:bg-card">
        <Kpi
          label={`Net flow, ${day(m.as_of)}`}
          source={["soso-etf", "cg-market-chart"]}
          tone={tone(t?.daily_net_inflow)}
          value={t?.daily_net_inflow !== null && t?.daily_net_inflow !== undefined ? signed(f.usd(t.daily_net_inflow), t.daily_net_inflow) : "--"}
          note={m.total_flow_sol !== null ? `about ${signed(f.sol(m.total_flow_sol), m.total_flow_sol)} SOL at the close` : "all US SOL ETFs"}
        />
        <Kpi label="Net assets" source={["soso-etf"]} value={f.usd(t?.net_assets)} note={t?.share_of_sol_market_cap ? `${f.pct(t.share_of_sol_market_cap, { decimals: 2 })} of SOL's market cap` : "all US SOL ETFs"} />
        <Kpi label="SOL held" source={["soso-etf"]} value={t?.sol_held ? f.sol(t.sol_held) : "--"} note="as the funds report it" />
        <Kpi label="Traded" source={["soso-etf"]} value={f.usd(t?.value_traded)} note={`shares, ${day(m.as_of)}`} />
      </div>
      <div className="overflow-x-auto xl:max-h-[520px] xl:overflow-y-auto">
        <table className="w-full text-[12px]">
          <thead className="xl:sticky xl:top-0 xl:z-[1] xl:bg-card">
            <tr>
              <th className={th}>Fund</th>
              <th className={thNum} title="Closing share price of the day">
                Close
              </th>
              <th className={thNum}>Change</th>
              <th className={thNum} title="Market price over the fund's net asset value per share, minus one">
                Prem./disc.
              </th>
              <th className={thNum} title="Net creations less redemptions, in USD, as the fund reports it">
                Net flow
              </th>
              <th className={thNum} title="The net flow at Coingecko's SOL price of the 4 pm New York close">
                In SOL
              </th>
              <th className={thNum}>Net assets</th>
              <th className={thNum}>Traded</th>
            </tr>
          </thead>
          <tbody>
            {m.rows.map((x) => {
              const q = x.quote;
              const flow = x.fund?.daily_net_inflow ?? null;
              return (
                <tr key={x.ticker} className="border-t border-border transition-colors hover:bg-muted/60">
                  <td className={td}>
                    {x.id ? (
                      <Link href={`/entity/${x.id}`} className="group flex items-center gap-2.5">
                        <Logo src={logoOf({ id: x.id, name: x.name, kind: "etf" })} name={x.name} size={16} />
                        <span className="w-12 shrink-0 font-semibold text-accent">{x.ticker}</span>
                        <span className="text-muted-foreground group-hover:underline">{x.issuer ?? ""}</span>
                      </Link>
                    ) : (
                      // a fund whose addresses are not traced yet: its market figures, no holder page
                      <span className="flex items-center gap-2.5" title="Addresses not traced yet">
                        <span aria-hidden="true" className="w-4 shrink-0" />
                        <span className="w-12 shrink-0 font-semibold text-foreground">{x.ticker}</span>
                        <span className="text-muted-foreground">{x.issuer ?? ""}</span>
                      </span>
                    )}
                  </td>
                  <td className={tdNum} title={q ? `Close of ${f.day(q.day)}, previous close ${f.usd(q.previous_close, "detailed")}` : undefined}>
                    {q ? f.usd(q.price, "detailed") : <span className="text-dim">--</span>}
                  </td>
                  <td className={`${tdNum} ${tone(q?.change_pct)}`}>{q ? f.pct(q.change_pct, { signed: true, decimals: 2 }) : "--"}</td>
                  <td className={tdNum}>{f.pct(x.fund?.premium, { signed: true, decimals: 2 })}</td>
                  <td className={`${tdNum} ${tone(flow)}`}>{flow === null ? <span className="text-dim" title="The fund published no flow for the day, which is not a flow of 0">not published</span> : flow === 0 ? "0" : signed(f.usd(flow), flow)}</td>
                  <td className={`${tdNum} ${tone(x.flow_sol)}`}>{x.flow_sol === null ? <span className="text-dim">--</span> : x.flow_sol === 0 ? "0" : signed(f.sol(x.flow_sol), x.flow_sol)}</td>
                  <td className={tdNum}>{f.usd(x.fund?.net_assets)}</td>
                  <td className={`${tdNum} text-muted-foreground`}>{f.usd(x.fund?.value_traded)}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <p className="border-t border-border px-3 py-2 font-sans text-[12px] text-dim">
        Closing prices of {day(m.quotes_day)} by{" "}
        <ExtLink href="https://www.alphavantage.co" className="text-[12px]">
          Alpha Vantage
        </ExtLink>
        . Flows, net assets, value traded and premium to NAV of {day(m.as_of)} by{" "}
        <ExtLink href="https://sosovalue.com" className="text-[12px]">
          SoSoValue
        </ExtLink>
        , as the funds report them the next day; in SOL at Coingecko&apos;s price of the 4 pm New York close
        {m.close ? `, ${f.usd(m.close.usd, "detailed")}` : ""}. The SOL moving in the funds&apos; own wallets is on the{" "}
        <Link href="/staking#flow" className="underline">
          staking tab
        </Link>
        .
      </p>
    </>
  );
}
