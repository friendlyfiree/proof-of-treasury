"use client";

import Link from "next/link";
import { Logo } from "@/components/logo";
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { type FeedCtx, type FeedEvent, type LastMoveInfo, UNIT, ago, agoLong, describe, eventKey } from "@/lib/feed";
import * as f from "@/lib/format";
import { LIVE_POLL_SECONDS, TX_URL } from "@/lib/transfers";
import { PRICE_EVENT } from "@/components/terminal/live-total";

type Filter = "sol" | "all" | "etf" | "treasury_company" | "government";
// the list opens on Solana; every other chain is one click away
const FIRST: Filter = "sol";
const FILTERS: { k: Filter; label: string }[] = [
  { k: "sol", label: "SOL" },
  { k: "all", label: "All chains" },
  { k: "etf", label: "ETFs" },
  { k: "treasury_company", label: "Treasuries" },
  { k: "government", label: "Governments" },
];
const PAGE = 6;
/** Replay: the latest moves of the chosen group, played again oldest first, one every REPLAY_MS. */
const REPLAY = 10;
const REPLAY_MS = 850;
const SIDE: Record<FeedEvent["type"], string> = {
  IN: "border-positive/40 bg-verified-bg text-positive",
  OUT: "border-negative/40 bg-negative/10 text-negative",
  STAKE: "border-border-strong text-foreground",
  UNSTAKE: "border-border-strong text-muted-foreground",
};

const LIVE_FIRST_MS = 4000;

const sort = (list: FeedEvent[]) => list.sort((a, b) => b.time - a.time);

/** Transfers, stakes and unstakes of the funds and companies we trace, newest first: the daily files, topped up from /api/live every 10 s while the tab is visible. */
export function LiveTransfers(props: { initial: FeedEvent[]; ctx: FeedCtx; prices: Record<string, number | null>; addresses: number; hot: number }) {
  const [events, setEvents] = useState<FeedEvent[]>(() => sort([...props.initial]));
  const [prices, setPrices] = useState(props.prices);
  const [polled, setPolled] = useState(props.hot);
  const [failed, setFailed] = useState(false);
  // when the addresses were last re-read: a quiet chain still shows it is being watched
  const [checkedAt, setCheckedAt] = useState<number | null>(null);
  const [fresh, setFresh] = useState<Set<string>>(new Set());
  const [filter, setFilter] = useState<Filter>(FIRST);
  const [shown, setShown] = useState(PAGE);
  const [now, setNow] = useState<number | null>(null);
  const [replay, setReplay] = useState<{ n: number; shown: number } | null>(null);
  const known = useRef(new Set(props.initial.map(eventKey)));
  const listRef = useRef<FeedEvent[]>([]);
  const ctx = props.ctx;
  const indexed = useMemo(() => new Set(ctx.indexed ?? []), [ctx]);

  useEffect(() => {
    let stop = false;
    let id: ReturnType<typeof setInterval> | undefined;
    const poll = async () => {
      try {
        const res = await fetch("/api/live", { cache: "no-store" });
        if (!res.ok) throw new Error(String(res.status));
        const body = (await res.json()) as { polled: Record<string, number>; prices: Record<string, number | null>; events: FeedEvent[] };
        if (stop) return;
        const added = body.events.filter((t) => !known.current.has(eventKey(t))).sort((a, b) => a.time - b.time);
        for (const t of added) {
          known.current.add(eventKey(t));
          if (t.type === "IN" || t.type === "OUT") window.dispatchEvent(new CustomEvent("pot:transfer", { detail: { id: t.id, type: t.type } })); // flashes the holder on the proof map
        }
        const newest = added.at(-1);
        if (newest) {
          const h = describe(newest, ctx).holder;
          const last: LastMoveInfo = { who: h?.ticker ?? f.shortName(h?.name ?? newest.id, h?.kind), href: h?.href ?? "/", type: newest.type, amount: `${f.sol(newest.amount)} ${UNIT[newest.coin] ?? newest.coin}`, time: newest.time };
          window.dispatchEvent(new CustomEvent("pot:last", { detail: last })); // the ticker's last move
        }
        setEvents((list) => {
          const map = new Map(list.map((t) => [eventKey(t), t]));
          for (const t of body.events) {
            const old = map.get(eventKey(t));
            if (!old || (old.pending && !t.pending)) map.set(eventKey(t), old?.usd ? { ...t, usd: old.usd } : t); // a pending Bitcoin transfer gets its block time
          }
          return sort([...map.values()]);
        });
        setFresh(new Set(added.map(eventKey)));
        setPrices((p) => ({ ...p, ...Object.fromEntries(Object.entries(body.prices).filter(([, v]) => v !== null)) }));
        if (Object.values(body.prices).some((v) => v !== null)) window.dispatchEvent(new CustomEvent(PRICE_EVENT, { detail: body.prices }));
        setPolled(Object.values(body.polled).reduce((a, b) => a + b, 0));
        setFailed(false);
        setCheckedAt(Date.now());
      } catch {
        if (!stop) setFailed(true);
      }
    };
    // poll while the tab is visible, pause while it is hidden
    const start = () => {
      if (id) return;
      poll();
      id = setInterval(poll, LIVE_POLL_SECONDS * 1000);
    };
    const pause = () => {
      clearInterval(id);
      id = undefined;
    };
    const onVisible = () => (document.visibilityState === "hidden" ? pause() : start());
    // the first live check waits until the page has settled, so the first screen stays still while it is read
    // and moves since the daily read arrive a few seconds later, as live ones do
    let first: ReturnType<typeof setTimeout> | undefined;
    const begin = () => {
      first = setTimeout(() => {
        if (stop) return;
        if (document.visibilityState !== "hidden") start();
        document.addEventListener("visibilitychange", onVisible);
      }, LIVE_FIRST_MS);
    };
    if (document.readyState === "complete") begin();
    else window.addEventListener("load", begin, { once: true });
    const tick = setInterval(() => setNow(Date.now()), 1000);
    setNow(Date.now());
    return () => {
      stop = true;
      clearTimeout(first);
      window.removeEventListener("load", begin);
      pause();
      clearInterval(tick);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [ctx]);

  const list = useMemo(
    () => events.filter((e) => (filter === "sol" ? e.chain === "solana" : filter === "all" ? true : describe(e, ctx).holder?.kind === filter)),
    [events, filter, ctx],
  );
  const last = list[0];
  // the list keeps the height it opens with: a filter with fewer moves leaves blank rows instead of
  // shortening the column, which would redraw the map beside it on the home page
  const boxRef = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const el = boxRef.current;
    if (!el || filter !== FIRST || shown !== PAGE || replay) return;
    // set on the element itself, not through React, so measuring never leaves it unset
    const measure = () => {
      el.style.minHeight = "";
      el.style.minHeight = `${el.offsetHeight}px`;
    };
    let live = true;
    measure();
    // web fonts change the rows' height: measure again once they are in, unless the filter changed meanwhile
    document.fonts?.ready.then(() => live && measure());
    window.addEventListener("resize", measure);
    return () => {
      live = false;
      window.removeEventListener("resize", measure);
    };
  }, [filter, shown, replay, events.length]);
  useEffect(() => {
    listRef.current = list;
  }, [list]);

  // each step shows the next older move of the replay, and flashes its holder on the proof map
  useEffect(() => {
    if (!replay) return;
    if (replay.shown >= replay.n) {
      const t = setTimeout(() => setReplay(null), 2000);
      return () => clearTimeout(t);
    }
    const t = setTimeout(() => {
      const e = listRef.current[replay.n - replay.shown - 1];
      if (e && (e.type === "IN" || e.type === "OUT")) window.dispatchEvent(new CustomEvent("pot:transfer", { detail: { id: e.id, type: e.type, time: e.time } }));
      setReplay({ n: replay.n, shown: replay.shown + 1 });
    }, replay.shown ? REPLAY_MS : 400);
    return () => clearTimeout(t);
  }, [replay]);
  const hidden = replay ? replay.n - replay.shown : 0;
  const view = hidden ? list.slice(hidden) : list;
  const arrived = replay ? new Set(replay.shown && list[hidden] ? [eventKey(list[hidden])] : []) : fresh;

  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 border-b border-border px-3 py-2 text-[12px]">
        <div className="flex flex-auto items-center gap-2">
        <p className="flex items-center gap-2 text-muted-foreground" aria-live="polite">
          <span className={`live-dot inline-block size-1.5 rounded-full ${failed ? "bg-negative" : replay ? "bg-accent" : "bg-positive"}`} aria-hidden />
          <span className="font-semibold tracking-wider text-foreground">{replay ? "REPLAY" : "LIVE"}</span>
          {replay ? (
            <span className="tracking-wider tabular-nums">
              {replay.shown}/{replay.n} REAL MOVES, OLDEST FIRST
            </span>
          ) : failed ? (
            <span className="text-negative">live check failed, retrying</span>
          ) : (
            <span className="tracking-wider tabular-nums">
              {last ? (now ? `LAST MOVE ${agoLong(now - last.time)} AGO` : "LAST MOVE") : "NO MOVES"}
              {checkedAt && now ? <span className="text-dim" title={`${polled} addresses re-read every ${LIVE_POLL_SECONDS} s`}>, CHECKED {Math.max(0, Math.round((now - checkedAt) / 1000))} S AGO</span> : null}
            </span>
          )}
        </p>
          {list.length > 1 ? (
            <button
              type="button"
              onClick={() => setReplay(replay ? null : { n: Math.min(REPLAY, list.length), shown: 0 })}
              title="Plays the latest moves of this group again, oldest first, each with its real time"
              className="ml-auto border border-border px-1.5 text-[12px] tracking-wider text-muted-foreground uppercase transition-colors hover:border-accent hover:text-accent"
            >
              {replay ? "Stop" : "▸ Replay"}
            </button>
          ) : null}
        </div>
        <div className="flex flex-wrap gap-1" role="group" aria-label="Filter transfers">
          {FILTERS.map((x) => (
            <button
              key={x.k}
              type="button"
              onClick={() => {
                setFilter(x.k);
                setShown(PAGE);
                setReplay(null);
              }}
              aria-pressed={filter === x.k}
              className={`border px-2 py-0.5 text-[12px] whitespace-nowrap uppercase tracking-wider transition-colors ${filter === x.k ? "border-accent bg-accent-soft text-accent" : "border-border text-muted-foreground hover:text-foreground"}`}
            >
              {x.label}
            </button>
          ))}
        </div>
      </div>

      <div ref={boxRef}>
      <ul className="text-[12px]">
        {view.slice(0, shown).map((e) => {
          const d = describe(e, ctx, prices[e.coin]);
          const h = d.holder;
          const k = eventKey(e);
          return (
            <li key={k} className={`border-t border-l-2 border-t-border px-3 py-1.5 first:border-t-0 hover:bg-muted/60 ${d.large ? "border-l-accent" : "border-l-transparent"} ${arrived.has(k) ? "arrive" : ""}`}>
              <div className="flex items-center gap-2">
                <span className="w-12 shrink-0 whitespace-nowrap text-muted-foreground tabular-nums sm:w-14" title={new Date(e.time).toISOString().replace("T", " ").slice(0, 16) + " UTC"}>
                  {e.pending ? <span className="text-partial">pending</span> : now ? `${ago(now - e.time)} ago` : f.day(new Date(e.time).toISOString())}
                </span>
                <Link href={h?.href ?? "/"} className="flex min-w-0 items-center gap-1.5 overflow-hidden hover:underline">
                  <Logo src={h?.logo} name={h?.name ?? e.id} size={14} />
                  {h?.ticker ? <span className="shrink-0 font-semibold text-accent">{h.ticker}</span> : null}
                  <span className={`truncate text-foreground ${h?.ticker ? "hidden sm:inline" : ""}`}>{f.shortName(h?.name ?? e.id, h?.kind)}</span>
                </Link>
                <span className={`inline-flex shrink-0 border px-1.5 font-medium tracking-wider ${SIDE[e.type]}`}>{e.type}</span>
                <span className={`ml-auto shrink-0 whitespace-nowrap tabular-nums ${d.large ? "font-semibold text-foreground" : ""}`}>
                  {f.sol(e.amount)} <span className="text-muted-foreground">{UNIT[e.coin] ?? e.coin}</span>
                </span>
                <span className={`w-14 shrink-0 text-right tabular-nums sm:w-16 ${d.large ? "text-accent" : "text-muted-foreground"}`} title="At the Coingecko price of the transfer's hour">
                  {f.usd(d.usd)}
                </span>
              </div>
              <div className="mt-0.5 flex flex-wrap items-center gap-x-2 text-muted-foreground sm:pl-16">
                <span className="min-w-0 break-words" title={e.cp ?? undefined}>
                  {d.counterparty || (e.type === "OUT" && h?.outNote ? <span>&rarr; {h.outNote}</span> : e.chain === "solana" ? null : <span className="text-dim">on {e.chain.charAt(0).toUpperCase() + e.chain.slice(1)}</span>)}
                  {d.via ? <span className="ml-1.5 text-dim">{d.via}</span> : null}
                </span>
                <span className="ml-auto shrink-0 tabular-nums">{d.share !== null ? `${f.pct(d.share, { decimals: d.share < 0.001 ? 3 : 2 })} of ${h?.kind === "etf" ? "fund" : "holdings"}` : ""}</span>
                {indexed.has(e.tx) ? (
                  <span className="shrink-0 text-dim" title="Read live through Solana RPC, since indexed by Coingecko's wallet transfers">
                    Coingecko
                  </span>
                ) : null}
                <a href={TX_URL[e.chain](e.tx)} target="_blank" rel="noreferrer" className="shrink-0 text-link hover:underline">
                  tx {e.tx.slice(0, 4)}
                </a>
              </div>
            </li>
          );
        })}
      </ul>
      {view.length > shown ? (
        <button type="button" onClick={() => setShown((n) => n + PAGE * 2)} className="w-full border-t border-border py-1.5 text-[12px] uppercase tracking-wider text-muted-foreground hover:bg-muted/60 hover:text-foreground">
          Show {Math.min(PAGE * 2, view.length - shown)} more
        </button>
      ) : null}
      {!list.length ? <p className="border-t border-border px-3 py-3 text-[12px] text-muted-foreground">No transfers in this group over the last 30 days.</p> : null}
      </div>
      <p className="border-t border-border px-3 py-2 font-sans text-[12px] text-dim">
        Moves of $1,000 or more over the last 30 days, netted per holder. The {polled} most recently active of {f.num(props.addresses)} addresses are checked every{" "}
        {LIVE_POLL_SECONDS} s while this tab is open; all are re-read daily. Value at the Coingecko price of the transfer&apos;s hour. A counterparty is named only when its address is in
        our label registry; &quot;via forward&quot; means an unlabeled address passed the SOL to that exchange within 48 hours.
      </p>
    </div>
  );
}
