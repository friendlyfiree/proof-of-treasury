"use client";

import Link from "next/link";
import { memo, useEffect, useRef, useState, useSyncExternalStore } from "react";
import * as f from "@/lib/format";
import { CELL, EVERY_MS, type FundRead, MIN_GAP_MS, type MonRow, type MonState, lastRead, readAll, serverSnapshot, snapshot, subscribe } from "@/lib/etf-live";
import { SLOTS_PER_EPOCH, TOLERANCE } from "@/lib/sol-live";
import { VERIFY_ETFS_EVENT } from "@/lib/verify-etfs";

const useMon = () => useSyncExternalStore(subscribe, snapshot, serverSnapshot);
const reduced = () => typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
/** Under this, a fund's SOL activating, unstaking or not delegated is left out: empty stake accounts hold only their rent. */
const SHOWN = 100;

/** Eases the shown number towards the latest figure. */
function useTween(to: number, on: boolean) {
  const [n, setN] = useState(to);
  const from = useRef(to);
  useEffect(() => {
    if (!on) {
      from.current = to;
      return setN(to);
    }
    let raf = 0;
    const a = from.current;
    const t0 = performance.now();
    const tick = (t: number) => {
      const p = Math.min((t - t0) / 260, 1);
      const v = a + (to - a) * (1 - Math.pow(1 - p, 3));
      from.current = v;
      setN(v);
      if (p < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [to, on]);
  return n;
}

/** The On-chain KPI: the daily read until a live read is complete, then that read's sum; stays on the last one whenever a read cannot finish. */
export function LiveOnchain({ daily }: { daily: number }) {
  const s = useMon();
  // the daily figure until a read is complete, then the live sum; a re-read keeps the last one until it is done
  const [shown, setShown] = useState(daily);
  useEffect(() => {
    if (s.phase === "done") setShown(s.sum);
  }, [s.phase, s.sum]);
  const n = useTween(shown, !reduced());
  return (
    <span className="tabular-nums" data-countup={s.phase === "off" || s.phase === "loading" ? "pending" : undefined}>
      {f.sol(n)}
    </span>
  );
}

/** The KPI's note: the daily count of attributed wallets, then how many accounts the live read covered. */
export function LiveOnchainNote({ daily }: { daily: string }) {
  const s = useMon();
  return <>{s.phase === "done" ? `${f.num(s.of)} accounts, re-read live` : daily}</>;
}

const since = (iso: string) => {
  const today = new Date().toISOString().slice(0, 10);
  return `${iso.slice(0, 10) === today ? "" : `${f.day(iso)}, `}${iso.slice(11, 16)} UTC`;
};

/** How the live read compares with the daily read, as a fact about the known accounts. Never an inflow or outflow. */
function change(fund: MonRow, r: FundRead): { same: boolean; short: string; long: string } {
  const d = r.sol - fund.total;
  if (Math.abs(d) <= Math.max(TOLERANCE * fund.total, 1e-6)) return { same: true, short: "", long: "" };
  const at = since(fund.read_at);
  return d > 0
    ? { same: false, short: `+${f.sol(d, "detailed")} SOL since ${at}`, long: `${fund.ticker} has ${f.sol(d, "detailed")} SOL more at its known accounts than at ${at}` }
    : {
        same: false,
        short: `${f.sol(-d, "detailed")} SOL moved since ${at}`,
        long: `${f.sol(-d, "detailed")} SOL moved from ${fund.ticker}'s known accounts since ${at}; the twice-daily read picks up new stake accounts`,
      };
}

/** What a fund's stake is doing right now, when there is enough of it to say. */
function stakeNow(r: FundRead): string {
  return [
    r.activating >= SHOWN ? `${f.sol(r.activating, "detailed")} activating` : "",
    r.deactivating >= SHOWN ? `${f.sol(r.deactivating, "detailed")} unstaking` : "",
    r.idle >= SHOWN ? `${f.sol(r.idle, "detailed")} in stake accounts, not delegated` : "",
  ]
    .filter(Boolean)
    .join(", ");
}

function epochLine(s: MonState) {
  if (!s.slot || !s.list) return null;
  const epoch = Math.floor(s.slot / SLOTS_PER_EPOCH);
  const done = (s.slot % SLOTS_PER_EPOCH) / SLOTS_PER_EPOCH;
  const times = Object.entries(s.list.epochs)
    .map(([e, t]) => [Number(e), t] as const)
    .sort((a, b) => a[0] - b[0]);
  // the epoch's length from the recorded start times, not a fixed guess
  const span = times.length > 1 ? (times.at(-1)![1] - times[0][1]) / (times.at(-1)![0] - times[0][0]) : null;
  const left = span ? Math.max(1, Math.round(((1 - done) * span) / 3600)) : null;
  return { epoch, pct: Math.floor(done * 100), left };
}

function summary(rows: MonRow[], reads: (FundRead | undefined)[]): string {
  const fs = rows.flatMap((fund, i) => (reads[i] ? [{ fund, r: reads[i]! }] : []));
  const by = (k: "activating" | "deactivating" | "idle") => fs.filter((x) => x.r[k] >= SHOWN).sort((a, b) => b.r[k] - a.r[k]);
  // the three largest by name, the rest as a count; each row's tooltip has its own figures
  const list = (xs: typeof fs, k: "activating" | "deactivating" | "idle") => {
    const named = xs.slice(0, 3).map((x) => `${x.fund.ticker} ${f.sol(x.r[k], "detailed")} SOL`).join(", ");
    const rest = xs.length - 3;
    return rest > 0 ? `${named} and ${rest} more ${rest === 1 ? "fund" : "funds"}` : named;
  };
  const act = by("activating");
  const deact = by("deactivating");
  const idle = by("idle");
  const moved = fs.map((x) => change(x.fund, x.r)).filter((c) => !c.same);
  const same = fs.length - moved.length;
  return `Now on-chain: ${[
    act.length === 1 ? `${act[0].fund.ticker} is activating ${f.sol(act[0].r.activating, "detailed")} SOL this epoch` : act.length ? `activating this epoch: ${list(act, "activating")}` : "no fund is activating stake",
    deact.length === 1 ? `${deact[0].fund.ticker} is unstaking ${f.sol(deact[0].r.deactivating, "detailed")} SOL` : deact.length ? `unstaking: ${list(deact, "deactivating")}` : "no fund is unstaking",
    ...(idle.length ? [`in stake accounts but not delegated: ${list(idle, "idle")}`] : []),
    ...moved.map((c) => c.long),
    `${same} of ${rows.length} funds match the daily read`,
  ].join("; ")}.`;
}

/** Four lines until the reader asks for the rest, so a longer or shorter summary never moves the panels below it. */
function Summary({ text }: { text: string }) {
  const [open, setOpen] = useState(false);
  const [over, setOver] = useState(false);
  const p = useRef<HTMLParagraphElement>(null);
  useEffect(() => {
    const el = p.current;
    if (!el || open) return;
    const check = () => setOver(el.scrollHeight > el.clientHeight + 1);
    check();
    const ro = new ResizeObserver(check);
    ro.observe(el);
    return () => ro.disconnect();
  }, [text, open]);
  const btn = "font-semibold tracking-[0.12em] text-accent hover:underline";
  return (
    <div className="relative min-w-0 flex-1 basis-[320px]">
      <p id="mon-summary" ref={p} className={`min-h-[54px] text-muted-foreground ${open ? "" : "line-clamp-3"}`}>
        {text}
        {open ? (
          <>
            {" "}
            <button type="button" onClick={() => setOpen(false)} aria-expanded="true" aria-controls="mon-summary" className={btn}>
              LESS
            </button>
          </>
        ) : null}
      </p>
      {over && !open ? (
        <button type="button" onClick={() => setOpen(true)} aria-expanded="false" aria-controls="mon-summary" className={`absolute right-0 bottom-0 bg-card pl-3 ${btn}`}>
          MORE
        </button>
      ) : null}
    </div>
  );
}

const ago = (ms: number) => (ms < 60_000 ? "just now" : `${Math.floor(ms / 60_000)} min ago`);

/**
 * The live read under the MON panel: the visitor's browser re-reads every account of the SOL ETFs, lights one cell per
 * account as its batch lands, and stamps each fund whose sum is within the tolerance of the daily read.
 * The rows come from the server, so nothing moves when the account list arrives.
 */
export function EtfMonitor({ rows, epoch, earned }: { rows: MonRow[]; epoch: number | null; earned: { sol: number } | null }) {
  const s = useMon();
  const [now, setNow] = useState(0);
  const tried = useRef(0);

  useEffect(() => {
    const go = () => {
      tried.current = Date.now();
      void readAll();
    };
    // after the page has loaded and gone quiet, so the read does not compete with the first paint
    let idle = 0;
    const start = () => {
      idle = window.requestIdleCallback ? window.requestIdleCallback(go, { timeout: 2000 }) : window.setTimeout(go, 600);
    };
    if (document.readyState === "complete") start();
    else window.addEventListener("load", start, { once: true });
    const stale = () => document.visibilityState === "visible" && Date.now() - Math.max(snapshot().at ?? 0, tried.current) > EVERY_MS;
    const tick = setInterval(() => {
      setNow(Date.now());
      if (stale()) go();
    }, 15_000);
    const vis = () => stale() && go();
    const verify = () => go();
    document.addEventListener("visibilitychange", vis);
    window.addEventListener(VERIFY_ETFS_EVENT, verify);
    setNow(Date.now());
    return () => {
      window.removeEventListener("load", start);
      if (window.cancelIdleCallback) window.cancelIdleCallback(idle);
      clearTimeout(idle);
      clearInterval(tick);
      document.removeEventListener("visibilitychange", vis);
      window.removeEventListener(VERIFY_ETFS_EVENT, verify);
    };
  }, []);

  // a reading that lands keeps the clock in step, so "checked just now" is true when it is printed
  useEffect(() => {
    if (s.at) setNow(Date.now());
  }, [s.at]);

  const busy = s.phase === "busy";
  const reading = s.phase === "loading" || s.phase === "reading";
  const done = s.phase === "done";
  const still = reduced();
  const ep = epochLine(s);
  // the store's funds follow the account list; match them to the rows by id
  const at = new Map((s.list?.funds ?? []).map((x, i) => [x.id, i]));
  // a read that stopped half way shows nothing of itself: the rows keep the daily read
  const reads = rows.map((r) => (busy || (still && !done) ? undefined : s.funds[at.get(r.id) ?? -1]));
  // a new read may start 30 s after the last one began: until then the button counts down instead of doing nothing
  const wait = now && lastRead() ? Math.max(0, MIN_GAP_MS - (now - lastRead())) : 0;
  const canReread = !reading && wait === 0;
  useEffect(() => {
    if (reading || !wait) return;
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, [reading, wait > 0]); // restarts only when the countdown starts or ends

  return (
    <div className="flex flex-1 flex-col border-t border-border" data-source="rpc-live" data-source-at="title">
      {/* every line here has its room from the first paint, so nothing below moves when the read lands */}
      <div className="border-b border-border px-3 py-1.5 text-[12px] leading-[18px]">
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
          <span className="flex items-center gap-2 font-semibold tracking-[0.14em] text-muted-foreground">
            <span className={`size-1.5 rounded-full ${busy ? "bg-negative" : reading ? "animate-pulse bg-accent motion-reduce:animate-none" : done ? "bg-verified" : "bg-dim"}`} aria-hidden="true" />
            LIVE READ
          </span>
          <span className="order-last basis-full tabular-nums text-muted-foreground max-sm:min-h-9 sm:truncate" aria-live="polite">
            {busy
              ? "Public RPC busy, showing the daily read"
              : done
                ? `${f.num(s.of)} accounts, slot ${f.num(s.slot ?? 0)}, read in ${((s.ms ?? 0) / 1000).toFixed(1)} s, checked ${ago(now - (s.at ?? now))}`
                : s.phase === "reading"
                  ? `Reading ${f.num(s.read)} of ${f.num(s.of)} accounts from Solana`
                  : `${f.num(rows.reduce((a, r) => a + r.n, 0))} accounts to re-read from your browser`}
          </span>
          <button
            type="button"
            onClick={() => {
              tried.current = Date.now();
              setNow(Date.now());
              void readAll();
            }}
            disabled={!canReread}
            title={reading ? "Reading every account now" : wait ? `The next re-read can start in ${Math.ceil(wait / 1000)} s (at most once every 30 s)` : "Re-read every account now (at most once every 30 s)"}
            className="ml-auto min-w-[136px] border border-border-strong px-1.5 py-0.5 text-center font-semibold tracking-[0.12em] whitespace-nowrap text-foreground tabular-nums hover:border-accent hover:text-accent disabled:cursor-default disabled:text-dim disabled:hover:border-border-strong disabled:hover:text-dim"
          >
            {reading ? "READING" : wait ? `RE-READ IN ${Math.ceil(wait / 1000)} S` : "RE-READ ALL"}
          </button>
        </div>
        <p className="mt-0.5 min-h-[18px] tabular-nums text-dim max-sm:min-h-9 sm:truncate">
          {ep ? `Epoch ${ep.epoch}, ${ep.pct}% done${ep.left ? `, next income in about ${ep.left} h` : ""}` : epoch ? `Epoch ${epoch}` : null}
          {earned ? <span className="max-md:hidden">. Last epoch +{f.sol(earned.sol, "detailed")} SOL</span> : null}
        </p>
      </div>

      <ul className="flex-1 divide-y divide-border">
        {rows.map((fund, i) => {
          const r = reads[i];
          const c = done && r ? change(fund, r) : null;
          return (
            <li
              key={fund.id}
              title={done && r ? stakeNow(r) || undefined : undefined}
              className="grid grid-cols-[60px_minmax(0,1fr)] items-center gap-x-3 px-3 py-0.5 sm:grid-cols-[56px_minmax(0,1fr)_minmax(0,140px)]"
            >
              <Link href={`/entity/${fund.id}`} className="text-[12px] font-semibold text-accent hover:underline">
                {fund.ticker}
              </Link>
              <div className="min-w-0">
                <Cells n={fund.n} cells={r?.cells} v={r ? r.read : -1} />
                <Bar n={fund.n} r={r} />
              </div>
              <div className="col-span-2 flex min-w-0 items-baseline justify-between gap-3 text-[12px] leading-[18px] tabular-nums sm:col-span-1 sm:flex-col sm:items-end sm:gap-0">
                <span className="whitespace-nowrap">
                  {c?.same ? (
                    <span className="mr-1.5 text-verified" title={`Re-read ${ago(now - (s.at ?? now))}, the same as the daily read`}>
                      ✓
                    </span>
                  ) : null}
                  {r && r.read > 0 ? `${f.sol(r.sol, "detailed")} SOL` : <span className="text-dim">{f.sol(fund.total, "detailed")} SOL daily</span>}
                </span>
                {c && !c.same ? (
                  <span className="max-w-full truncate text-accent" title={c.long}>
                    {c.short}
                  </span>
                ) : null}
              </div>
            </li>
          );
        })}
      </ul>

      <div className="flex flex-wrap items-start gap-x-4 gap-y-1 border-t border-border px-3 py-2 text-[12px] leading-[18px]">
        <Summary text={done ? summary(rows, reads) : busy ? "The figures above are the daily read." : " "} />
        <Legend />
      </div>
    </div>
  );
}

/** One cell per account, its state in data-s; v changes when the fund's batch lands, so only that fund re-renders. */
const Cells = memo(function Cells({ n, cells }: { n: number; cells?: Uint8Array; v: number }) {
  return (
    <div className="mon-cells max-sm:hidden" aria-hidden="true">
      {Array.from({ length: n }, (_, i) => (
        <i key={i} data-s={cells?.[i] || undefined} />
      ))}
    </div>
  );
});

/** On phones: one thin bar per fund, filling as its accounts are read, then split by what the SOL is doing. */
function Bar({ n, r }: { n: number; r?: FundRead }) {
  const p = r ? r.read / n : 0;
  const full = !!r && p >= 1 && r.sol > 0;
  const parts: [number, number][] = full
    ? [
        [r.sol - r.activating - r.deactivating - r.idle - r.wallet, CELL.active],
        [r.activating, CELL.activating],
        [r.deactivating, CELL.deactivating],
        [r.idle, CELL.idle],
        [r.wallet, CELL.wallet],
      ]
    : [[p, CELL.wallet]];
  const of = full ? r.sol : 1;
  return (
    <div className="mon-cells mon-bar sm:hidden" aria-hidden="true">
      {parts.map(([v, s], k) => (v > 0 ? <i key={k} data-s={s} style={{ width: `${Math.max((v / of) * 100, v / of > 0.001 ? 0.8 : 0)}%` }} /> : null))}
    </div>
  );
}

function Legend() {
  const items: [number, string][] = [
    [CELL.active, "staked"],
    [CELL.activating, "activating"],
    [CELL.deactivating, "unstaking"],
    [CELL.idle, "not delegated"],
    [CELL.wallet, "wallet"],
  ];
  return (
    <span className="ml-auto flex flex-wrap items-center gap-x-3 gap-y-1 text-dim">
      {items.map(([s, t]) => (
        <span key={t} className="mon-cells mon-key items-center gap-1.5">
          <i data-s={s} aria-hidden="true" />
          {t}
        </span>
      ))}
    </span>
  );
}
