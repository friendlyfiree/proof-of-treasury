"use client";

import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import { CgCredit } from "@/components/cg";
import { afterLoad } from "@/lib/after-load";
import { Logo } from "@/components/logo";
import { type Described, type FeedCtx, type FeedEvent, UNIT, describe, eventKey, holderKey, smallCut } from "@/lib/feed";
import * as f from "@/lib/format";
import { LIVE_POLL_SECONDS, TX_URL } from "@/lib/transfers";

type Filter = "all" | "etf" | "treasury_company" | "government";
const FILTERS: { k: Filter; label: string }[] = [
  { k: "all", label: "All" },
  { k: "etf", label: "ETFs" },
  { k: "treasury_company", label: "Treasuries" },
  { k: "government", label: "Governments" },
];
const CHAIN: Record<FeedEvent["chain"], string> = { solana: "Solana", bitcoin: "Bitcoin", ethereum: "Ethereum", arbitrum: "Arbitrum", avalanche: "Avalanche" };
const PAGE = 24;
const DAY = 86_400_000;

const amountText = (e: FeedEvent) => {
  const n = e.amount >= 100 ? f.solInt(e.amount) : f.sol(e.amount, "detailed");
  const sign = e.type === "OUT" ? f.MINUS : e.type === "IN" ? "+" : "";
  return `${sign}${n} ${UNIT[e.coin] ?? e.coin.toUpperCase()}`;
};
const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const dayLabel = (ms: number) => `${WEEKDAYS[new Date(ms).getUTCDay()]}, ${f.day(new Date(ms).toISOString())}`;
const timeLabel = (ms: number) => new Date(ms).toISOString().slice(11, 16);

function shareText(e: FeedEvent, d: Described): string {
  const who = d.holder ? `${d.holder.name}${d.holder.ticker ? ` (${d.holder.ticker})` : ""}` : "A fund";
  const dir = e.type === "OUT" ? "out" : e.type === "IN" ? "in" : e.type === "STAKE" ? "staked" : "unstaked";
  return `${who}: ${f.solInt(e.amount)} ${UNIT[e.coin] ?? ""} ${dir}${d.share !== null ? `, ${f.pct(d.share)} of the fund` : ""}. Read on ${CHAIN[e.chain]}.`;
}

function Row({ e, d, fresh, origin }: { e: FeedEvent; d: Described; fresh: boolean; origin: string }) {
  const h = d.holder;
  const tone = e.type === "OUT" ? "text-ink-negative" : e.type === "IN" ? "text-ink-verified" : "";
  const share = `https://x.com/intent/post?text=${encodeURIComponent(shareText(e, d))}&url=${encodeURIComponent(`${origin}${h?.href ?? "/"}`)}`;
  return (
    <li className={`grid grid-cols-[2.75rem_minmax(0,1fr)] gap-x-3 border-t border-dashed border-paper-rule px-3 py-2.5 first:border-t-0 sm:grid-cols-[3.25rem_minmax(0,1fr)] sm:px-5 ${fresh ? "print-in" : ""} ${d.large ? "bg-[rgb(154_90_0/0.07)]" : ""}`}>
      <span className="pt-px text-paper-dim tabular-nums">{e.pending ? "now" : timeLabel(e.time)}</span>
      <div className="min-w-0">
        <div className="flex items-baseline justify-between gap-3">
          <p className="flex min-w-0 flex-wrap items-center gap-x-2">
            {h ? (
              <Link href={h.href} className="flex min-w-0 items-center gap-1.5 font-semibold hover:underline">
                <Logo src={h.logo} name={h.name} size={14} />
                <span className="truncate">{h.ticker ?? f.shortName(h.name, h.kind)}</span>
              </Link>
            ) : null}
            <span className={e.type === "STAKE" || e.type === "UNSTAKE" ? "font-semibold text-ink-above" : "text-paper-dim"}>{d.label}</span>
            {e.pending ? <span className="font-semibold text-ink-partial">Seen before confirmation</span> : null}
            {d.large ? <span className="font-semibold text-ink-partial">Large</span> : null}
          </p>
          <p className={`shrink-0 font-semibold tabular-nums ${tone}`}>{amountText(e)}</p>
        </div>
        <div className="flex flex-wrap items-baseline justify-between gap-x-3">
          <p className="max-w-full min-w-0 truncate text-paper-dim">
            {[d.counterparty, e.chain !== "solana" ? `on ${CHAIN[e.chain]}` : null].filter(Boolean).join(" ")}
          </p>
          <p className="ml-auto text-right text-paper-dim tabular-nums">
            {[d.share !== null ? `${f.pct(d.share, { decimals: d.share < 0.001 ? 2 : 1 })} of holdings` : null, d.usd !== null ? f.usd(d.usd) : null].filter(Boolean).join(" · ")}
            {" · "}
            <a href={TX_URL[e.chain](e.tx)} target="_blank" rel="noopener noreferrer" className="underline decoration-dotted underline-offset-2 hover:decoration-solid">
              tx<span className="sr-only"> on the {CHAIN[e.chain]} explorer</span>
            </a>
            {d.large ? (
              <>
                {" · "}
                <a href={share} target="_blank" rel="noopener noreferrer" className="font-semibold underline decoration-dotted underline-offset-2 hover:decoration-solid">
                  share
                </a>
              </>
            ) : null}
          </p>
        </div>
      </div>
    </li>
  );
}

/** Net flow per holder over the last 24 hours, in USD at the transfer's hour. */
function NetBars({ rows, now, last }: { rows: { key: string; ticker: string; net: number; href: string }[]; now: number; last: number | null }) {
  const max = Math.max(...rows.map((r) => Math.abs(r.net)), 1);
  return (
    <div className="mb-6">
      <h3 className="text-sm font-semibold">Net flows, last 24 hours</h3>
      {rows.length ? (
        <ul className="mt-2 space-y-1">
          {rows.map((r) => (
            <li key={r.key} className="grid grid-cols-[5.5rem_1fr_6.5rem] items-center gap-3 text-xs">
              <Link href={r.href} className="-my-1 truncate py-1 font-mono font-semibold hover:underline">
                {r.ticker}
              </Link>
              <span className="relative h-2.5" aria-hidden="true">
                <span className="absolute inset-y-0 left-1/2 w-px bg-border-strong" />
                <span
                  className={`absolute inset-y-0 ${r.net >= 0 ? "left-1/2 origin-left bg-positive" : "right-1/2 origin-right bg-negative"}`}
                  style={{ width: "50%", transform: `scaleX(${Math.abs(r.net) / max})` }}
                />
              </span>
              <span className={`text-right tabular-nums ${r.net >= 0 ? "text-positive" : "text-negative"}`}>{f.signed(r.net, (x) => f.usd(x))}</span>
            </li>
          ))}
        </ul>
      ) : (
        <p className="mt-2 text-xs text-muted-foreground">No holder moved coins in the last 24 hours.{last ? ` The last transfer was ${f.ago(now - last)}.` : ""}</p>
      )}
    </div>
  );
}

/** Transfers of attributed holders, printed on a till roll: the daily files, topped up from /api/live every few seconds. */
export function LiveFeed(props: { initial: FeedEvent[]; complete: boolean; ctx: FeedCtx; prices: Record<string, number | null>; fetchedAt: string }) {
  const [events, setEvents] = useState<FeedEvent[]>(props.initial);
  const [complete, setComplete] = useState(props.complete);
  const [prices, setPrices] = useState(props.prices);
  const [checked, setChecked] = useState<number | null>(null);
  const [failed, setFailed] = useState(false);
  const [fresh, setFresh] = useState<Set<string>>(new Set());
  const [filter, setFilter] = useState<Filter>("all");
  const [small, setSmall] = useState(false);
  const [shown, setShown] = useState(PAGE);
  const [now, setNow] = useState(() => Date.parse(props.fetchedAt));
  const [origin, setOrigin] = useState("https://proof-of-treasury.vercel.app");
  const known = useRef(new Set(props.initial.map(eventKey)));

  useEffect(() => {
    setOrigin(window.location.origin);
    let stop = false;
    let retry: ReturnType<typeof setTimeout> | undefined;
    const poll = async () => {
      try {
        const res = await fetch("/api/live", { cache: "no-store" });
        if (!res.ok) throw new Error(String(res.status));
        const body = (await res.json()) as { checked_at: string; prices: Record<string, number | null>; events: FeedEvent[] };
        if (stop) return;
        const added = body.events.filter((t) => !known.current.has(eventKey(t)));
        for (const t of added) known.current.add(eventKey(t));
        setEvents((list) => {
          const map = new Map(list.map((t) => [eventKey(t), t]));
          for (const t of body.events) {
            const old = map.get(eventKey(t));
            if (!old || (old.pending && !t.pending)) map.set(eventKey(t), { ...t, usd: old?.usd ?? t.usd }); // a pending Bitcoin transfer gets its block time
          }
          return [...map.values()].sort((a, b) => b.time - a.time);
        });
        if (added.length) setFresh(new Set(added.map(eventKey)));
        setPrices((p) => ({ ...p, ...Object.fromEntries(Object.entries(body.prices).filter(([, v]) => v !== null)) }));
        setChecked(Date.parse(body.checked_at));
        setFailed(false);
        // after a quiet spell the edge serves its last copy once while it refreshes: ask again soon
        if (Date.now() - Date.parse(body.checked_at) > 2 * LIVE_POLL_SECONDS * 1000 && !retry) retry = setTimeout(() => ((retry = undefined), poll()), 3000);
      } catch {
        if (!stop) setFailed(true);
      }
    };
    // the page carries the newest rows only: once it has painted, load the rest of the 30 days,
    // then check live, so a live check never marks an older transfer as new
    const start = () => {
      const rest = props.complete
        ? Promise.resolve()
        : fetch("/api/feed")
            .then((r) => (r.ok ? (r.json() as Promise<FeedEvent[]>) : Promise.reject(new Error(String(r.status)))))
            .then((all) => {
              if (stop) return;
              for (const t of all) known.current.add(eventKey(t));
              setEvents((list) => {
                const map = new Map(all.map((t) => [eventKey(t), t]));
                for (const t of list) map.set(eventKey(t), t);
                return [...map.values()].sort((a, b) => b.time - a.time);
              });
              setComplete(true);
            })
            .catch(() => undefined);
      rest.then(() => {
        if (!stop) poll();
      });
    };
    const cancel = afterLoad(start);
    const id = setInterval(poll, LIVE_POLL_SECONDS * 1000);
    const tick = setInterval(() => setNow(Date.now()), 15_000);
    setNow(Date.now());
    return () => {
      stop = true;
      cancel();
      clearTimeout(retry);
      clearInterval(id);
      clearInterval(tick);
    };
  }, []);

  const described = useMemo(() => events.map((e) => ({ e, d: describe(e, props.ctx, prices[e.coin]) })), [events, props.ctx, prices]);
  const cut = smallCut(prices.solana ?? null);
  const list = useMemo(
    () =>
      described.filter(({ e, d }) => {
        if (filter !== "all" && d.holder?.kind !== filter) return false;
        if (small) return true;
        return e.coin === "solana" ? e.amount >= 100 : d.usd === null || d.usd >= cut;
      }),
    [described, filter, small, cut],
  );
  const hidden = described.length - list.length;
  const last = events.find((e) => e.type === "IN" || e.type === "OUT")?.time ?? null;

  const net = useMemo(() => {
    const by = new Map<string, { key: string; ticker: string; net: number; href: string }>();
    for (const { e, d } of described) {
      if (e.time < now - DAY || (e.type !== "IN" && e.type !== "OUT") || d.usd === null || !d.holder) continue;
      const k = holderKey(e);
      const cur = by.get(k) ?? { key: k, ticker: d.holder.ticker ?? f.shortName(d.holder.name, d.holder.kind), net: 0, href: d.holder.href };
      cur.net += e.type === "IN" ? d.usd : -d.usd;
      by.set(k, cur);
    }
    return [...by.values()].filter((r) => Math.abs(r.net) >= 1).sort((a, b) => Math.abs(b.net) - Math.abs(a.net)).slice(0, 8);
  }, [described, now]);

  // group the visible rows by UTC day
  const days: { day: string; rows: typeof list }[] = [];
  for (const item of list.slice(0, shown)) {
    const day = dayLabel(item.e.time);
    if (days.at(-1)?.day !== day) days.push({ day, rows: [] });
    days.at(-1)!.rows.push(item);
  }

  return (
    <section id="live" aria-label="Live transfers" className="scroll-mt-20">
      <header className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1 pb-2">
        <h2 className="flex items-center gap-2.5 text-base font-semibold">
          <span className={`live-dot size-2 rounded-full ${failed ? "bg-dim" : "bg-positive"}`} aria-hidden="true" />
          Transfers, as they happen
        </h2>
        <p className="text-xs text-muted-foreground" aria-live="polite">
          {last ? `Last transfer ${f.ago(now - last)}. ` : ""}
          {failed ? "Live check paused, showing the daily snapshot." : checked ? `Checked ${f.ago(Math.max(0, now - checked))}, every ${LIVE_POLL_SECONDS} s.` : "Checking the most active addresses."}
        </p>
      </header>
      <div className="rule pt-4">
        <NetBars rows={net} now={now} last={last} />
        <div className="mb-3 flex flex-wrap items-center justify-between gap-3 text-xs">
          <div className="flex gap-1" role="group" aria-label="Filter by holder">
            {FILTERS.map((x) => (
              <button
                key={x.k}
                type="button"
                onClick={() => {
                  setFilter(x.k);
                  setShown(PAGE);
                }}
                aria-pressed={filter === x.k}
                className={`border px-2.5 py-1 transition-colors duration-[var(--dur-ui)] ${filter === x.k ? "border-accent text-accent" : "border-border-strong text-muted-foreground hover:text-foreground"}`}
              >
                {x.label}
              </button>
            ))}
          </div>
          <label className="flex cursor-pointer items-center gap-2 text-muted-foreground">
            <input type="checkbox" checked={small} onChange={(e) => setSmall(e.target.checked)} className="accent-[var(--accent)]" />
            Show moves under 100 SOL{hidden && !small && complete ? ` (${hidden} hidden)` : ""}
          </label>
        </div>
        <div className="relative">
          <div className="relative z-10 h-3 rounded-[3px] border border-border-strong bg-card shadow-[inset_0_2px_6px_rgba(0,0,0,0.8)]" aria-hidden="true" />
          <div className="paper torn-bottom mx-2 -mt-1.5 bg-paper pb-6 font-mono text-xs leading-[1.55] text-paper-ink">
            {days.length ? (
              days.map((g) => (
                <div key={g.day}>
                  <p className="flex items-center gap-3 px-4 pt-4 pb-1 text-paper-dim sm:px-5">
                    <span className="h-px flex-1 border-t border-dashed border-paper-rule" />
                    {g.day}
                    <span className="h-px flex-1 border-t border-dashed border-paper-rule" />
                  </p>
                  <ul>
                    {g.rows.map(({ e, d }) => (
                      <Row key={eventKey(e)} e={e} d={d} fresh={fresh.has(eventKey(e))} origin={origin} />
                    ))}
                  </ul>
                </div>
              ))
            ) : (
              <p className="px-5 pt-6 text-paper-dim">No transfers for this filter in the last 30 days.</p>
            )}
            {list.length > shown ? (
              <div className="px-5 pt-4 text-center">
                <button type="button" onClick={() => setShown((n) => n + PAGE * 2)} className="border border-paper-ink/40 px-3 py-1 hover:bg-paper-ink hover:text-paper">
                  Print older transfers{complete ? ` (${list.length - shown})` : ""}
                </button>
              </div>
            ) : null}
          </div>
        </div>
        <p className="mt-3 text-xs text-muted-foreground">
          Transfers of attributed addresses over the last 30 days, netted per holder: moves between a holder&apos;s own addresses cancel out. Values at the price of each transfer&apos;s hour,
          <CgCredit className="underline" />. Counterparty names come from validators&apos; own on-chain info and our registry; others show as unlabeled wallets.
        </p>
      </div>
    </section>
  );
}
