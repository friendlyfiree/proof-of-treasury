"use client";

import Link from "next/link";
import { type CSSProperties, useEffect, useState, useSyncExternalStore } from "react";
import { Logo } from "@/components/logo";
import * as f from "@/lib/format";
import { MIN_GAP_MS, type MonRow, lastRead, readAll, serverSnapshot, snapshot, subscribe } from "@/lib/etf-live";
import { TOLERANCE } from "@/lib/sol-live";

// "Check it yourself": the visitor's browser re-reads every account of the SOL ETFs on Solana and checks each fund
// against the daily read. The calls go through /api/rpc, which passes on read methods only: public Solana nodes refuse
// account reads that come from a browser. Nothing starts on its own: the read begins with the button (or `verify etfs`).

const useMon = () => useSyncExternalStore(subscribe, snapshot, serverSnapshot);
type FundState = "wait" | "reading" | "same" | "moved";

const CHIP: Record<FundState, string> = {
  wait: "border-border-strong text-dim",
  reading: "border-accent/60 text-accent",
  same: "border-verified/60 bg-verified/10 text-verified",
  moved: "border-partial/60 bg-partial/10 text-partial",
};

/** The button, the progress and the result; with `chips`, one chip per fund that lights up as its accounts land. */
export function VerifyCard({ rows, chips = false }: { rows: MonRow[]; chips?: boolean }) {
  const s = useMon();
  const [now, setNow] = useState(0);
  const accounts = rows.reduce((a, r) => a + r.n, 0);
  const reading = s.phase === "loading" || s.phase === "reading";
  const done = s.phase === "done";
  const at = new Map((s.list?.funds ?? []).map((x, i) => [x.id, i]));
  const states: FundState[] = rows.map((r) => {
    const x = s.funds[at.get(r.id) ?? -1];
    if (!x || (!done && x.read < r.n)) return x && x.read > 0 ? "reading" : "wait";
    return Math.abs(x.sol - r.total) <= Math.max(TOLERANCE * r.total, 1e-6) ? "same" : "moved";
  });
  const same = states.filter((x) => x === "same").length;
  const moved = rows.filter((_, i) => states[i] === "moved").map((r) => r.ticker);
  // a new read may start 30 s after the last one began
  const wait = now && lastRead() ? Math.max(0, MIN_GAP_MS - (now - lastRead())) : 0;
  useEffect(() => {
    if (reading || !wait) return;
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, [reading, wait > 0]); // restarts only when the countdown starts or ends
  useEffect(() => {
    if (done) setNow(Date.now());
  }, [done]);

  const go = () => {
    setNow(Date.now());
    void readAll();
  };
  const post = `I re-read all ${f.num(s.of || accounts)} accounts of the ${rows.length} SOL ETFs on Solana from my own browser: ${f.sol(s.sum, "detailed")} SOL, read live at slot ${f.num(s.slot ?? 0)}.`;
  const list = (xs: string[]) => (xs.length <= 3 ? xs.join(", ").replace(/, ([^,]*)$/, " and $1") : `${xs.slice(0, 3).join(", ")} and ${xs.length - 3} more`);
  const btn = "inline-flex items-center gap-2 border px-3 py-1.5 text-[12px] font-semibold tracking-[0.12em] whitespace-nowrap";

  return (
    <div className="flex flex-col gap-3 px-3 py-3" data-source="rpc-live" data-source-at="title" aria-live="polite">
      {done ? (
        <div className="flex flex-col items-start gap-2">
          <span className="vc-stamp border-2 border-verified px-2.5 py-1 text-[15px] font-semibold tracking-[0.1em] text-verified">
            ✓ {rows.length} SOL ETFS RE-READ LIVE
          </span>
          <p className="font-sans text-[13px] text-muted-foreground">
            <span className="text-foreground tabular-nums">{f.sol(s.sum, "detailed")} SOL</span> at {f.num(s.of)} accounts, read by your browser at slot{" "}
            <span className="tabular-nums">{f.num(s.slot ?? 0)}</span> in {((s.ms ?? 0) / 1000).toFixed(1)} s.{" "}
            {moved.length ? (
              <>
                {same} {same === 1 ? "fund is" : "funds are"} within 0.5% of the daily read; {list(moved)} moved SOL since then (in amber, each fund&apos;s page shows where).
              </>
            ) : (
              "Every fund is within 0.5% of the daily read."
            )}
          </p>
          <p className="font-sans text-[12px] text-dim">
            This checks what the addresses hold, not whose they are. The evidence for each fund&apos;s addresses is on its page, as in{" "}
            <Link href="/entity/fidelity-fsol#why" className="text-accent hover:underline">
              Fidelity&apos;s case
            </Link>
            .
          </p>
        </div>
      ) : (
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
          <p className="min-w-0 flex-1 basis-[260px] font-sans text-[13px] text-muted-foreground">
            {s.phase === "busy" ? (
              "The Solana RPC is busy right now. The figures stay those of the daily read; try again in a minute."
            ) : reading ? (
              <>
                Reading <span className="text-foreground tabular-nums">{f.num(s.read)}</span> of <span className="tabular-nums">{f.num(s.of || accounts)}</span> accounts from Solana...
              </>
            ) : (
              <>
                <span className="text-foreground">Don&apos;t take our word for it.</span> Your browser reads all {f.num(accounts)} accounts of the {rows.length} SOL ETFs on Solana through a read-only proxy, adds them up and checks each fund against our daily read. About 5 seconds.
              </>
            )}
          </p>
        </div>
      )}
      {reading ? (
        <span className="relative block h-[6px] bg-muted" aria-hidden="true">
          <span className="absolute inset-y-0 left-0 bg-accent transition-[width] duration-200" style={{ width: `${s.of ? (s.read / s.of) * 100 : 4}%` }} />
        </span>
      ) : null}
      {chips ? (
        <ul className="grid grid-cols-4 gap-1" aria-label="Funds">
          {rows.map((r, i) => (
            <li key={r.id} className={`vc-chip flex items-center justify-center gap-1 overflow-hidden border px-0.5 py-0.5 text-center text-[12px] font-semibold whitespace-nowrap tabular-nums transition-colors duration-300 ${CHIP[states[i]]}`} style={{ "--i": i } as CSSProperties} title={`${r.name}: ${f.num(r.n)} accounts`}>
              {states[i] === "same" ? "✓" : states[i] === "moved" ? "±" : ""}
              <Logo src={r.logo} name={r.name} size={12} />
              {r.ticker}
            </li>
          ))}
        </ul>
      ) : null}
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={go}
          disabled={reading || wait > 0}
          className={`${btn} ${done ? "border-border-strong bg-panel-head text-foreground hover:border-accent hover:text-accent" : "border-accent bg-accent text-accent-foreground hover:brightness-110"} disabled:cursor-default disabled:border-border-strong disabled:bg-panel-head disabled:text-dim`}
        >
          {reading ? "READING..." : wait ? `RE-READ IN ${Math.ceil(wait / 1000)} S` : done ? "RE-READ" : `▶ VERIFY ${rows.length} SOL ETFS NOW`}
        </button>
        {done ? (
          <a href={`https://x.com/intent/tweet?text=${encodeURIComponent(post)}&url=${encodeURIComponent("https://proof-of-treasury.vercel.app/etfs")}`} target="_blank" rel="noopener noreferrer" className={`${btn} border-border-strong bg-panel-head text-foreground hover:border-accent hover:text-accent`}>
            POST ON X
          </a>
        ) : null}
        {chips ? (
          <Link href="/etfs#mon" className="ml-auto font-sans text-[12px] text-muted-foreground hover:text-foreground">
            Every account, cell by cell &rarr;
          </Link>
        ) : null}
      </div>
    </div>
  );
}
