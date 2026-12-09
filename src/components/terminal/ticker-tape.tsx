import Link from "next/link";
import { CgText } from "@/components/cg";
import { Logo } from "@/components/logo";
import { etfStaking, read, rows, solPrice, underwater } from "@/lib/data";
import { LivePrice, LiveVsEntry } from "@/components/terminal/live-total";
import * as f from "@/lib/format";
import { rowLogo } from "@/lib/logos";
import { type LastMoveInfo, UNIT, holderKey } from "@/lib/feed";
import { feedData } from "@/lib/feed-data";
import { atLeast } from "@/lib/status";
import { MIN_USD } from "@/lib/transfers";
import { LastMove } from "./last-move";
import { livePrices } from "@/lib/server/env";
import { market } from "@/lib/market";

type Item = { key: string; href?: string; logo?: string | null; label: string; name?: string; value: string; delta?: { text: string; up: boolean } | null; live?: { coin: string; usd: number }; entry?: { avg: number; usd: number }; note?: string; quote?: { price: string; change: string; up: boolean | null } };

function items(live: boolean): Item[] {
  const price = solPrice();
  const out: Item[] = [];
  // coin prices from Coingecko, re-priced live in the browser; a copy without a key says when they are from
  const saved = read<{ fetched_at: string; prices: Record<string, { usd: number | null }> }>("coingecko/mnav.json");
  const cg = saved?.prices ?? {};
  if (!live && saved) out.push({ key: "prices-at", label: "COINGECKO PRICES OF", value: `${f.day(saved.fetched_at).toUpperCase()} ${saved.fetched_at.slice(11, 16)} UTC` });
  const coins: [string, string, number | null | undefined][] = [["solana", "SOL/USD", price?.usd], ["bitcoin", "BTC/USD", cg.bitcoin?.usd], ["ethereum", "ETH/USD", cg.ethereum?.usd]];
  for (const [coin, label, usd] of coins) if (usd) out.push({ key: coin, label, value: f.usd(usd, "detailed"), live: { coin, usd } });
  // what the ETFs paid for the SOL they hold, against the live price (the COST panel on /etfs)
  const avg = underwater()?.etf.avg_entry;
  if (avg && price) out.splice(out.findIndex((it) => it.key === "solana") + 1, 0, { key: "etf-entry", href: "/etfs#cost", label: "ETF AVG ENTRY", value: f.usd(avg, "detailed"), entry: { avg, usd: price.usd } });
  const staking = etfStaking();
  if (staking?.sol) out.push({ key: "etf-staking", href: "/staking#rwd", label: "ETF STAKING LAST EPOCH", value: `+${f.sol(staking.sol, "detailed")} SOL${staking.usd ? ` (${f.usd(staking.usd)})` : ""}` });
  // the US funds' reported net flow of the last trading day (SoSoValue), next to the staking income
  const mkt = market();
  const flow = mkt?.total?.daily_net_inflow;
  if (mkt?.as_of && flow !== null && flow !== undefined)
    out.push({ key: "etf-flow", href: "/etfs#mkt", label: "US SOL ETF FLOW", value: f.day(mkt.as_of).replace(/ \d{4}$/, "").toUpperCase(), delta: { text: `${flow > 0 ? "+" : ""}${f.usd(flow)}`, up: flow >= 0 } });
  const all = rows();
  for (const r of all.filter((r) => r.kind === "etf" && r.ticker).sort((a, b) => (b.disclosed?.sol ?? 0) - (a.disclosed?.sol ?? 0))) {
    const held = r.disclosed?.sol ?? r.onchain_sol;
    if (held === null || held === undefined) continue;
    // the closing share price of a US fund (Alpha Vantage), after its SOL
    const q = mkt?.rows.find((x) => x.id === r.id)?.quote;
    out.push({
      quote: q ? { price: f.usd(q.price, "detailed"), change: f.pct(q.change_pct, { signed: true, decimals: 2 }), up: q.change_pct === 0 ? null : q.change_pct > 0 } : undefined,
      key: r.id,
      href: `/entity/${r.id}`,
      logo: rowLogo(r),
      label: r.ticker!,
      name: f.shortName(r.name, "etf"),
      value: `${f.sol(held)} SOL`,
      delta: r.coverage !== null ? { text: `COV ${f.pct(r.coverage)}`, up: atLeast(r.coverage) } : null,
    });
  }
  for (const r of all.filter((r) => r.kind === "company" && r.disclosed).sort((a, b) => b.disclosed!.sol - a.disclosed!.sol).slice(0, 10)) {
    const vsCost = r.avg_cost_usd && price ? price.usd / r.avg_cost_usd - 1 : null;
    out.push({
      key: r.id,
      href: `/entity/${r.id}`,
      logo: rowLogo(r),
      label: r.ticker ?? r.name,
      name: r.ticker ? f.shortName(r.name) : undefined,
      value: `${f.sol(r.disclosed!.sol)} SOL`,
      delta: vsCost !== null ? { text: `${f.pct(vsCost, { signed: true })} VS COST`, up: vsCost >= 0 } : null,
      // Coingecko's mNAV, from the same snapshot as the SOL price
      note: r.m_nav !== null && r.m_nav !== undefined ? `mNAV ${f.ratio(r.m_nav)}` : undefined,
    });
  }
  return out;
}

function Row({ list, hidden }: { list: Item[]; hidden?: boolean }) {
  return (
    <ul className="flex shrink-0 items-center" aria-hidden={hidden || undefined}>
      {list.map((it) => {
        const body = (
          <>
            {it.href && it.logo !== undefined ? <Logo src={it.logo} name={it.name ?? it.label} size={14} /> : null}
            <span className="font-semibold text-accent">{it.label}</span>
            {it.name ? <span className="-ml-1 text-muted-foreground">{it.name}</span> : null}
            {it.live ? (
              <LivePrice coin={it.live.coin} usd={it.live.usd} />
            ) : (
              <span className="text-foreground tabular-nums" data-num={it.entry ? "etf-avg-entry" : undefined}>
                {it.value}
              </span>
            )}
            {it.entry ? <LiveVsEntry avg={it.entry.avg} usd={it.entry.usd} /> : null}
            {it.delta ? <span className={`tabular-nums ${it.delta.up ? "text-positive" : "text-negative"}`}>{it.delta.text}</span> : null}
            {it.note ? <span className="text-muted-foreground tabular-nums">{it.note}</span> : null}
            {it.quote ? (
              <span className="flex items-center gap-1.5 tabular-nums">
                <span className="text-foreground">{it.quote.price}</span>
                <span className={it.quote.up === null ? "text-muted-foreground" : it.quote.up ? "text-positive" : "text-negative"}>{it.quote.change}</span>
              </span>
            ) : null}
          </>
        );
        return (
          <li key={it.key} className="flex items-center border-r border-border px-4">
            {it.href && !hidden ? (
              // no prefetch: a dozen holder pages fetched with every page would compete with it for the network and the main thread
              <Link href={it.href} prefetch={false} className="flex items-center gap-2 hover:underline">
                {body}
              </Link>
            ) : (
              <span className="flex items-center gap-2">{body}</span>
            )}
          </li>
        );
      })}
    </ul>
  );
}

/** The newest move in the daily files, and the names the ticker needs to show a newer one. */
function lastMove(): { initial: LastMoveInfo; names: Record<string, { who: string; href: string }> } | null {
  const feed = feedData();
  if (!feed) return null;
  const names = Object.fromEntries(Object.entries(feed.ctx.holders).map(([k, h]) => [k, { who: h.ticker ?? f.shortName(h.name, h.kind), href: h.href }]));
  const e = feed.events.find((x) => (x.usd ?? MIN_USD) >= MIN_USD && names[holderKey(x)]);
  if (!e) return null;
  const n = names[holderKey(e)];
  return { initial: { ...n, type: e.type, amount: `${f.sol(e.amount)} ${UNIT[e.coin] ?? e.coin}`, time: e.time }, names };
}

/** Scrolling tape of real figures, after the last move. The list is rendered twice so the loop has no seam. */
export function TickerTape() {
  const list = items(livePrices());
  const last = lastMove();
  return (
    <div className="tape flex h-7 overflow-hidden border-b border-border bg-[#050607] text-[12px] leading-7" aria-label="Holdings ticker">
      {last ? <LastMove initial={last.initial} names={last.names} /> : null}
      <div className="relative min-w-0 flex-1 overflow-hidden" data-source="cg-simple-price cg-market-chart rpc-history rpc-rewards issuer">
        <div className="tape-track flex">
          <Row list={list} />
          <Row list={list} hidden />
        </div>
        <div className="pointer-events-none absolute inset-y-0 left-0 w-10 bg-gradient-to-r from-[#050607] to-transparent" />
        <div className="pointer-events-none absolute inset-y-0 right-0 w-10 bg-gradient-to-l from-[#050607] to-transparent" />
      </div>
      {/* prices and mNAV in the tape are Coingecko figures: the guide's text form, outside the scrolling part */}
      <CgText className="shrink-0 border-l border-border px-3 text-muted-foreground" />
    </div>
  );
}
