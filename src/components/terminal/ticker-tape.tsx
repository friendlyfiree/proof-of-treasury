import Link from "next/link";
import { Logo } from "@/components/logo";
import { rows, solPrice } from "@/lib/data";
import * as f from "@/lib/format";
import { rowLogo } from "@/lib/logos";
import { type LastMoveInfo, UNIT, holderKey } from "@/lib/feed";
import { feedData } from "@/lib/feed-data";
import { MIN_USD } from "@/lib/transfers";
import { LastMove } from "./last-move";

type Item = { key: string; href?: string; logo?: string | null; label: string; name?: string; value: string; delta?: { text: string; up: boolean } | null };

function items(): Item[] {
  const price = solPrice();
  const out: Item[] = [];
  if (price) out.push({ key: "sol", label: "SOL/USD", value: f.usd(price.usd, "detailed"), delta: null });
  const all = rows();
  for (const r of all.filter((r) => r.kind === "etf" && r.ticker).sort((a, b) => (b.disclosed?.sol ?? 0) - (a.disclosed?.sol ?? 0))) {
    const held = r.disclosed?.sol ?? r.onchain_sol;
    if (held === null || held === undefined) continue;
    out.push({
      key: r.id,
      href: `/entity/${r.id}`,
      logo: rowLogo(r),
      label: r.ticker!,
      name: f.shortName(r.name, "etf"),
      value: `${f.sol(held)} SOL`,
      delta: r.coverage !== null ? { text: `COV ${f.pct(r.coverage)}`, up: r.coverage >= 0.98 } : null,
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
            {it.href ? <Logo src={it.logo} name={it.name ?? it.label} size={14} /> : null}
            <span className="font-semibold text-accent">{it.label}</span>
            {it.name ? <span className="-ml-1 text-muted-foreground">{it.name}</span> : null}
            <span className="text-foreground tabular-nums">{it.value}</span>
            {it.delta ? <span className={`tabular-nums ${it.delta.up ? "text-positive" : "text-negative"}`}>{it.delta.text}</span> : null}
          </>
        );
        return (
          <li key={it.key} className="flex items-center border-r border-border px-4">
            {it.href && !hidden ? (
              <Link href={it.href} className="flex items-center gap-2 hover:underline">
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
  const list = items();
  const last = lastMove();
  return (
    <div className="tape flex h-7 overflow-hidden border-b border-border bg-[#050607] text-[12px] leading-7" aria-label="Holdings ticker">
      {last ? <LastMove initial={last.initial} names={last.names} /> : null}
      <div className="relative min-w-0 flex-1 overflow-hidden">
        <div className="tape-track flex">
          <Row list={list} />
          <Row list={list} hidden />
        </div>
        <div className="pointer-events-none absolute inset-y-0 left-0 w-10 bg-gradient-to-r from-[#050607] to-transparent" />
        <div className="pointer-events-none absolute inset-y-0 right-0 w-10 bg-gradient-to-l from-[#050607] to-transparent" />
      </div>
    </div>
  );
}
