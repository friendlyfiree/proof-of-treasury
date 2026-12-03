"use client";

import Link from "next/link";
import { Logo } from "@/components/logo";
import { useEffect, useMemo, useRef, useState } from "react";
import * as f from "@/lib/format";
import { coinLabel } from "@/lib/mnav";
import { LIVE_POLL_SECONDS, TX_URL, type Transfer, type TransferEntity, entityKey, transferKey } from "@/lib/transfers";

type Entity = TransferEntity & { href: string; logo?: string | null };
type Filter = "all" | TransferEntity["kind"];
const FILTERS: { k: Filter; label: string }[] = [
  { k: "all", label: "All" },
  { k: "etf", label: "ETFs" },
  { k: "treasury_company", label: "Treasuries" },
  { k: "government", label: "Governments" },
];
const CHAIN: Record<Transfer["chain"], string> = { solana: "Solana", bitcoin: "Bitcoin", ethereum: "Ethereum", arbitrum: "Arbitrum", avalanche: "Avalanche" };
const PAGE = 20;
const WEEK = 7 * 86_400_000;

function ago(ms: number): string {
  const s = Math.max(0, Math.round(ms / 1000));
  if (s < 60) return `${s}s`;
  if (s < 3600) return `${Math.floor(s / 60)}m`;
  if (s < 86_400) return `${Math.floor(s / 3600)}h`;
  return `${Math.floor(s / 86_400)}d`;
}
const sort = (list: Transfer[]) => list.sort((a, b) => b.time - a.time);

/** Latest transfers of ETFs, treasury companies and governments: the daily file, topped up from /api/live every few seconds. */
export function LiveTransfers(props: { initial: Transfer[]; entities: Record<string, Entity>; prices: Record<string, number | null>; addresses: number; hot: number }) {
  const [events, setEvents] = useState<Transfer[]>(() => sort([...props.initial]));
  const [prices, setPrices] = useState(props.prices);
  const [checked, setChecked] = useState<number | null>(null);
  const [polled, setPolled] = useState(props.hot);
  const [failed, setFailed] = useState(false);
  const [fresh, setFresh] = useState<Set<string>>(new Set());
  const [filter, setFilter] = useState<Filter>("all");
  const [shown, setShown] = useState(PAGE);
  const [now, setNow] = useState<number | null>(null);
  const known = useRef(new Set(props.initial.map(transferKey)));

  useEffect(() => {
    let stop = false;
    let retry: ReturnType<typeof setTimeout> | undefined;
    const poll = async () => {
      try {
        const res = await fetch("/api/live", { cache: "no-store" });
        if (!res.ok) throw new Error(String(res.status));
        const body = (await res.json()) as { checked_at: string; polled: Record<string, number>; prices: Record<string, number | null>; events: Transfer[] };
        if (stop) return;
        const added = body.events.filter((t) => !known.current.has(transferKey(t)));
        for (const t of added) {
          known.current.add(transferKey(t));
          window.dispatchEvent(new CustomEvent("pot:transfer", { detail: { id: t.id, type: t.type } })); // flashes the holder on the proof map
        }
        setEvents((list) => {
          const map = new Map(list.map((t) => [transferKey(t), t]));
          for (const t of body.events) {
            const old = map.get(transferKey(t));
            if (!old || (old.pending && !t.pending)) map.set(transferKey(t), t); // a pending Bitcoin transfer gets its block time
          }
          return sort([...map.values()]);
        });
        setFresh(new Set(added.map(transferKey)));
        setPrices((p) => ({ ...p, ...Object.fromEntries(Object.entries(body.prices).filter(([, v]) => v !== null)) }));
        setPolled(Object.values(body.polled).reduce((a, b) => a + b, 0));
        setChecked(Date.parse(body.checked_at));
        setFailed(false);
        // After a quiet spell the edge serves its last copy once while it refreshes in the background: ask again soon.
        if (Date.now() - Date.parse(body.checked_at) > 2 * LIVE_POLL_SECONDS * 1000 && !retry) retry = setTimeout(() => ((retry = undefined), poll()), 3000);
      } catch {
        if (!stop) setFailed(true);
      }
    };
    poll();
    const id = setInterval(poll, LIVE_POLL_SECONDS * 1000);
    const tick = setInterval(() => setNow(Date.now()), 1000);
    setNow(Date.now());
    return () => {
      stop = true;
      clearTimeout(retry);
      clearInterval(id);
      clearInterval(tick);
    };
  }, []);

  const usd = (t: Transfer) => (prices[t.coin] ? t.amount * prices[t.coin]! : null);
  const list = useMemo(() => events.filter((t) => filter === "all" || props.entities[entityKey(t.chain, t.id)]?.kind === filter), [events, filter, props.entities]);
  const week = useMemo(() => {
    const since = (now ?? Date.now()) - WEEK;
    const w = list.filter((t) => t.time >= since);
    const sum = (side: Transfer["type"]) => w.filter((t) => t.type === side).reduce((a, t) => a + (usd(t) ?? 0), 0);
    return { n: w.length, in: sum("IN"), out: sum("OUT") };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [list, now, prices]);

  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 border-b border-border px-3 py-2 text-[11px]">
        <p className="flex items-center gap-2 text-muted-foreground" aria-live="polite">
          <span className={`live-dot inline-block size-1.5 rounded-full ${failed ? "bg-negative" : "bg-positive"}`} aria-hidden />
          <span className="font-semibold tracking-wider text-foreground">LIVE</span>
          {failed ? (
            <span className="text-negative">live check failed, retrying</span>
          ) : (
            <span className="tabular-nums">
              {checked && now ? `updated ${ago(now - checked)} ago` : "connecting"} · polling every {LIVE_POLL_SECONDS} s
              {events[0] && now ? ` · newest transfer ${ago(now - events[0].time)} ago` : ""}
            </span>
          )}
        </p>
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
              className={`border px-2 py-0.5 text-[10px] uppercase tracking-wider transition-colors ${filter === x.k ? "border-accent bg-accent-soft text-accent" : "border-border text-muted-foreground hover:text-foreground"}`}
            >
              {x.label}
            </button>
          ))}
        </div>
      </div>

      <dl className="grid grid-cols-3 border-b border-border text-[11px]">
        {[
          { l: "In, last 7 days", v: f.usd(week.in), cls: "text-positive" },
          { l: "Out, last 7 days", v: f.usd(week.out), cls: "text-negative" },
          { l: "Transfers", v: String(week.n), cls: "" },
        ].map((k, i) => (
          <div key={k.l} className={`px-3 py-2 ${i ? "border-l border-border" : ""}`}>
            <dt className="text-[10px] uppercase tracking-[0.14em] text-muted-foreground">{k.l}</dt>
            <dd className={`mt-0.5 text-[16px] tabular-nums ${k.cls}`}>{k.v}</dd>
          </div>
        ))}
      </dl>

      <div className="overflow-x-auto">
        <table className="w-full min-w-[640px] text-[12px]">
          <thead>
            <tr className="text-[10px] uppercase tracking-[0.12em] text-muted-foreground">
              <th className="h-7 px-3 text-left font-medium">When</th>
              <th className="h-7 px-3 text-left font-medium">Who</th>
              <th className="h-7 px-3 text-left font-medium">Chain</th>
              <th className="h-7 px-3 text-left font-medium">Side</th>
              <th className="h-7 px-3 text-right font-medium">Amount</th>
              <th className="h-7 px-3 text-right font-medium">Value</th>
              <th className="h-7 px-3 text-right font-medium">Tx</th>
            </tr>
          </thead>
          <tbody>
            {list.slice(0, shown).map((t) => {
              const e = props.entities[entityKey(t.chain, t.id)];
              const k = transferKey(t);
              return (
                <tr key={k} className={`border-t border-border hover:bg-muted/60 ${fresh.has(k) ? "arrive" : ""}`}>
                  <td className="px-3 py-1.5 whitespace-nowrap text-muted-foreground tabular-nums" title={new Date(t.time).toISOString().replace("T", " ").slice(0, 16) + " UTC"}>
                    {t.pending ? <span className="text-partial">pending</span> : now ? `${ago(now - t.time)} ago` : f.day(new Date(t.time).toISOString())}
                  </td>
                  <td className="max-w-[260px] px-3 py-1.5">
                    <Link href={e?.href ?? "/"} className="flex min-w-0 items-center gap-2 hover:underline">
                      <Logo src={e?.logo} name={e?.name ?? t.id} size={14} />
                      {e?.ticker ? <span className="shrink-0 font-semibold text-accent">{e.ticker}</span> : null}
                      <span className="truncate text-foreground">{f.shortName(e?.name ?? t.id, e?.kind)}</span>
                    </Link>
                  </td>
                  <td className="px-3 py-1.5 text-muted-foreground">{CHAIN[t.chain]}</td>
                  <td className="px-3 py-1.5">
                    <span className={`inline-flex border px-1.5 text-[10px] font-medium tracking-wider ${t.type === "IN" ? "border-positive/40 bg-verified-bg text-positive" : "border-negative/40 bg-negative/10 text-negative"}`}>{t.type}</span>
                  </td>
                  <td className="px-3 py-1.5 text-right whitespace-nowrap tabular-nums">
                    {f.sol(t.amount)} <span className="text-muted-foreground">{coinLabel(t.coin)}</span>
                  </td>
                  <td className="px-3 py-1.5 text-right text-muted-foreground tabular-nums">{f.usd(usd(t))}</td>
                  <td className="px-3 py-1.5 text-right">
                    <a href={TX_URL[t.chain](t.tx)} target="_blank" rel="noreferrer" className="text-link hover:underline">
                      {t.tx.slice(0, 6)}
                    </a>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      {list.length > shown ? (
        <button type="button" onClick={() => setShown((n) => n + PAGE)} className="w-full border-t border-border py-1.5 text-[11px] uppercase tracking-wider text-muted-foreground hover:bg-muted/60 hover:text-foreground">
          Show {Math.min(PAGE, list.length - shown)} more
        </button>
      ) : null}
      {!list.length ? <p className="border-t border-border px-3 py-3 text-[12px] text-muted-foreground">No transfers in this group over the last 30 days.</p> : null}
      <p className="border-t border-border px-3 py-2 font-sans text-[11px] text-dim">
        Transfers of $1,000 or more by attributed addresses over the last 30 days, netted per holder: moves between a holder&apos;s own addresses cancel out. The {polled}{" "}
        most recently active addresses are checked every {LIVE_POLL_SECONDS} s on Bitcoin (mempool.space), Ethereum (Blockscout) and Solana; all {props.addresses.toLocaleString("en-US")} are
        re-read daily (Arbitrum and Avalanche too). Values at the current price. BNB and HYPE transfers are not read yet.
      </p>
    </div>
  );
}
