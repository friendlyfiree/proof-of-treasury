"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { type CSSProperties, useEffect, useRef, useState } from "react";
import { Credit } from "@/components/cg";
import { Logo } from "@/components/logo";
import type { FlowCardData, FlowCardFund, FlowTotal, FlowWindow } from "@/lib/flow-card";
import * as f from "@/lib/format";
import { quoteChange, quotePrice, quoteTitle, quoteTone } from "@/lib/quote";

// The flow card: the SOL that went into and out of the SOL ETFs whose addresses hold what they report, over 24 hours,
// 7 days or 30 days, with a link and a PNG to share. Opened from the home page, or read whole at /flows/{window}.

const WINDOWS: FlowWindow[] = ["24h", "7d", "30d"];
const LABEL: Record<FlowWindow, string> = { "24h": "24H", "7d": "7D", "30d": "30D" };
const SPAN: Record<FlowWindow, string> = { "24h": "24 hours", "7d": "7 days", "30d": "30 days" };

/** whole SOL with its sign: +28,568, -1,121, 0 */
const signed = (n: number) => {
  const r = Math.round(n);
  return r === 0 ? "0" : `${r > 0 ? "+" : "-"}${f.num(Math.abs(r))}`;
};
const whole = (n: number) => f.num(Math.round(n));
const signedUsd = (n: number) => (Math.abs(n) < 0.5 ? "$0" : `${n > 0 ? "+" : ""}${f.usd(n)}`);
const tone = (n: number) => (Math.round(n) > 0 ? "text-positive" : Math.round(n) < 0 ? "text-negative" : "text-muted-foreground");
const stamp = (iso: string) => `${f.day(iso)}, ${iso.slice(11, 16)} UTC`;
/** "7 Dec 06:11": the ends of the 24-hour chart */
const clock = (iso: string) => `${f.day(iso).replace(/ \d{4}$/, "")} ${iso.slice(11, 16)}`;
const pctTone = (r: number) => (r > 0 ? "text-positive" : r < 0 ? "text-negative" : "text-muted-foreground");

/** Counts from the last shown value to a new one; reduced motion shows it at once. */
function useCount(to: number, ms = 1000): number {
  const [n, setN] = useState(to);
  const from = useRef(0);
  useEffect(() => {
    const start = from.current;
    from.current = to;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      setN(to);
      return;
    }
    let raf = 0;
    const t0 = performance.now();
    const tick = (t: number) => {
      const p = Math.min(Math.max((t - t0) / ms, 0), 1);
      setN(start + (to - start) * (1 - Math.pow(1 - p, 3)));
      if (p < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [to, ms]);
  return n;
}

const PLOT = 72; // px of the bars: in above the line, out below it, one scale
const STEP_MS: Record<FlowWindow, number> = { "24h": 3_600_000, "7d": 86_400_000, "30d": 86_400_000 };

/** SOL in and out by hour or day, under Coingecko's SOL price over the same time. A bar under the pointer (or the arrow keys) reads out below. */
function Chart({ t, win }: { t: FlowTotal; win: FlowWindow }) {
  const [at, setAt] = useState<number | null>(null);
  const n = t.ins.length;
  const topIn = Math.max(0, ...t.ins);
  const topOut = Math.max(0, ...t.outs);
  const all = Math.max(1, topIn + topOut);
  // the line sits where both sides have room for their tallest bar
  const zero = Math.min(PLOT - 6, Math.max(6, (topIn / all) * PLOT));
  const px = (v: number) => (v ? Math.max(2, (v / all) * PLOT) : 0);
  // a value on every bar where they are wide, else on the tallest of each side
  const says = (v: number, top: number) => v > 0 && (win === "7d" ? v >= all * 0.04 : v === top);
  const end = (i: number) => new Date(Date.parse(t.from) + (i + 1) * STEP_MS[win]).toISOString();
  const lo = Math.min(...t.prices);
  const hi = Math.max(...t.prices);
  const line = t.prices.map((v, i) => `${i ? "L" : "M"}${((i / (t.prices.length - 1)) * 100).toFixed(2)} ${(22 - ((v - lo) / (hi - lo || 1)) * 20).toFixed(2)}`).join("");
  const [first, last] = [t.prices[0], t.prices.at(-1)];
  const move = first && last ? last / first - 1 : null;
  const pick = (e: React.PointerEvent<HTMLDivElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    setAt(Math.min(n - 1, Math.max(0, Math.floor(((e.clientX - r.left) / r.width) * n))));
  };
  const onKey = (e: React.KeyboardEvent) => {
    if (e.key !== "ArrowLeft" && e.key !== "ArrowRight") return;
    e.preventDefault();
    setAt(Math.min(n - 1, Math.max(0, (at ?? (e.key === "ArrowRight" ? -1 : n)) + (e.key === "ArrowRight" ? 1 : -1))));
  };
  return (
    <div className="min-w-0">
      {t.prices.length > 1 && move !== null ? (
        <>
          <p className="flex justify-between text-[12px] leading-none text-muted-foreground tabular-nums">
            <span>SOL {f.usd(first, "detailed")}</span>
            <span>
              {f.usd(last, "detailed")} <span className={pctTone(move)}>{f.pct(move, { signed: true, decimals: 1 })}</span>
            </span>
          </p>
          <svg viewBox="0 0 100 24" preserveAspectRatio="none" className="mt-1 block h-6 w-full" aria-hidden="true">
            <path d={line} fill="none" stroke="var(--muted-foreground)" strokeWidth={1.5} strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
          </svg>
        </>
      ) : null}
      <div
        tabIndex={0}
        role="group"
        aria-label={`SOL in and out by ${win === "24h" ? "hour" : "day"}, ${SPAN[win]}. Left and right arrow keys step through the bars.`}
        onPointerMove={pick}
        onPointerLeave={() => setAt(null)}
        onKeyDown={onKey}
        onBlur={() => setAt(null)}
        className="relative my-4 outline-none focus-visible:ring-1 focus-visible:ring-accent"
        style={{ height: PLOT }}
      >
        <span className="absolute inset-x-0 h-px bg-border-strong" style={{ top: zero }} />
        {t.ins.map((v, i) => {
          const out = t.outs[i];
          const box = { left: `${(i / n) * 100}%`, width: `${100 / n}%` };
          return (
            <span key={i} className={`absolute inset-y-0 px-px ${at === i ? "bg-muted" : ""}`} style={box}>
              <span className="relative block h-full" aria-hidden="true">
                {v ? <span className="fc-col absolute inset-x-0 bg-positive/80" style={{ height: px(v), bottom: PLOT - zero, "--i": i } as CSSProperties} /> : null}
                {out ? <span className="fc-col absolute inset-x-0 bg-negative/80" data-neg="" style={{ height: px(out), top: zero + 1, "--i": i } as CSSProperties} /> : null}
                {says(v, topIn) ? (
                  <span className="absolute left-1/2 -translate-x-1/2 text-[12px] leading-none whitespace-nowrap text-foreground tabular-nums" style={{ bottom: PLOT - zero + px(v) + 2 }}>
                    +{f.sol(v).replace(/\.\d+(?=[KMB])/, "")}
                  </span>
                ) : null}
                {says(out, topOut) ? (
                  <span className="absolute left-1/2 -translate-x-1/2 text-[12px] leading-none whitespace-nowrap text-foreground tabular-nums" style={{ top: zero + px(out) + 4 }}>
                    -{f.sol(out).replace(/\.\d+(?=[KMB])/, "")}
                  </span>
                ) : null}
              </span>
            </span>
          );
        })}
      </div>
      <p className="flex h-4 justify-between gap-3 text-[12px] leading-4 whitespace-nowrap text-dim tabular-nums" aria-live="polite">
        {at === null ? (
          <>
            <span>{win === "24h" ? clock(t.from) : f.day(t.from).replace(/ \d{4}$/, "")}</span>
            <span>in and out by {win === "24h" ? "hour" : "day"}</span>
            <span>{win === "24h" ? clock(t.to) : f.day(t.to).replace(/ \d{4}$/, "")}</span>
          </>
        ) : (
          <>
            <span className="text-foreground">
              {win === "24h" ? "Hour" : "24 h"} to {clock(end(at))}
            </span>
            <span>
              <span className="text-positive">+{whole(t.ins[at])}</span> in, <span className="text-negative">-{whole(t.outs[at])}</span> out
            </span>
          </>
        )}
      </p>
    </div>
  );
}

/** "7 Dec 14:02 UTC" */
const when = (ms: number) => {
  const iso = new Date(ms).toISOString();
  return `${f.day(iso).replace(/ \d{4}$/, "")} ${iso.slice(11, 16)} UTC`;
};

// fund, moves, share price, in, out, net with its bar, USD; on phones the fund and its net, with the rest under them
const COLS = "grid grid-cols-[minmax(0,1fr)_112px] gap-x-3 px-4 sm:grid-cols-[minmax(0,1.25fr)_56px_112px_72px_80px_minmax(0,1.15fr)_56px] sm:px-6";

/** Logo, ticker, flag of the listing and issuer, linked to the fund's page. */
function Fund({ x, issuer = true }: { x: FlowCardFund; issuer?: boolean }) {
  return (
    <Link href={x.href} className="flex min-w-0 items-center gap-2 hover:underline" title={x.issuer}>
      <Logo src={x.logo} name={x.issuer} size={16} />
      <span className="shrink-0 text-[13px] leading-none font-semibold text-accent">{x.ticker}</span>
      {x.flag ? (
        // eslint-disable-next-line @next/next/no-img-element -- 64 px PNG
        <img src={x.flag.file} alt={`Listed in ${x.flag.code.toUpperCase()}`} title={`Listed in ${x.flag.code.toUpperCase()}`} width={14} height={10} className="h-[10px] w-[14px] shrink-0 rounded-[1px] object-cover" />
      ) : null}
      {issuer ? <span className="min-w-0 truncate font-sans text-[12px] leading-4 text-muted-foreground">{x.issuer}</span> : null}
    </Link>
  );
}

function Row({ x, win, max, i, open, onToggle }: { x: FlowCardFund; win: FlowWindow; max: number; i: number; open: boolean; onToggle: () => void }) {
  const w = x.w[win];
  const share = max ? Math.abs(w.net) / max : 0;
  return (
    <li className={`fc-row ${COLS} items-center gap-y-1 border-t border-border py-1.5 sm:py-[5px]`} style={{ "--i": i } as CSSProperties}>
      <Fund x={x} />
      <span className={`text-right text-[14px] leading-none font-semibold tabular-nums sm:hidden ${tone(w.net)}`}>{signed(w.net)}</span>
      <span className="flex items-baseline gap-3 sm:contents">
        <button type="button" onClick={onToggle} aria-expanded={open} aria-label={`${f.count(w.moves, "move")} of ${x.ticker}: ${open ? "close" : "see the largest"}`} className="text-[12px] leading-none whitespace-nowrap text-muted-foreground tabular-nums hover:text-accent sm:text-right">
          {f.num(w.moves)}
          <span className="sm:hidden"> {w.moves === 1 ? "move" : "moves"}</span> {open ? "▾" : "▸"}
        </button>
        <span className="flex items-baseline gap-1.5 text-[12px] leading-none whitespace-nowrap tabular-nums sm:justify-end" title={x.quote ? quoteTitle(x.quote) : "No listing of this fund is quoted"}>
          {x.quote ? (
            <>
              <span className={quoteTone(x.quote)}>{quoteChange(x.quote)}</span>
              <span className="text-dim sm:w-[50px] sm:text-right">{quotePrice(x.quote)}</span>
            </>
          ) : (
            <span className="text-dim">--</span>
          )}
        </span>
      </span>
      <span className={`hidden text-right text-[13px] leading-none tabular-nums sm:block ${Math.round(w.in) ? "text-positive" : "text-dim"}`}>{Math.round(w.in) ? `+${whole(w.in)}` : "0"}</span>
      <span className={`hidden text-right text-[13px] leading-none tabular-nums sm:block ${Math.round(w.out) ? "text-negative" : "text-dim"}`}>{Math.round(w.out) ? `-${whole(w.out)}` : "0"}</span>
      <span className="flex min-w-0 items-center gap-3">
        {/* the net against the largest net of the window: right of the line in, left of it out */}
        <span className="relative h-[6px] min-w-0 flex-1 bg-muted" aria-hidden="true">
          <span className="absolute inset-y-0 left-1/2 w-px bg-border-strong" />
          {Math.round(w.net) !== 0 ? (
            <span
              className={`fc-bar absolute inset-y-0 ${w.net > 0 ? "left-1/2 origin-left bg-positive" : "right-1/2 origin-right bg-negative"}`}
              style={{ width: `${Math.max(1.5, share * 50)}%`, "--i": i } as CSSProperties}
            />
          ) : null}
        </span>
        <span className={`hidden w-[80px] text-right text-[13px] leading-none font-semibold tabular-nums sm:inline ${tone(w.net)}`}>{signed(w.net)}</span>
      </span>
      <span className="hidden text-right text-[12px] leading-none text-muted-foreground tabular-nums sm:block">{signedUsd(w.usd)}</span>
      {open ? (
        // the largest moves behind the row, each with its transaction on Solscan
        <ul className="col-span-full my-1 space-y-1 border-l-2 border-accent/50 pl-3 text-[12px] tabular-nums">
          {w.top.map((m) => (
            <li key={m.sig} className="flex flex-wrap items-baseline gap-x-3">
              <span className={`w-[88px] text-right font-semibold ${m.sol > 0 ? "text-positive" : "text-negative"}`}>{signed(m.sol)} SOL</span>
              <span className="text-muted-foreground">{when(m.t)}</span>
              <span className="min-w-0 truncate text-dim">
                {m.sol > 0 ? "from" : "to"} {m.cp ?? "an address outside the fund"}
              </span>
              <a href={`https://solscan.io/tx/${m.sig}`} target="_blank" rel="noopener noreferrer" className="ml-auto text-link hover:underline">
                tx &#8599;
              </a>
            </li>
          ))}
          {w.moves > w.top.length ? <li className="text-dim">and {f.count(w.moves - w.top.length, "smaller move")}; every move is on the fund&apos;s page.</li> : null}
        </ul>
      ) : null}
    </li>
  );
}

/** The card itself: a headline net, the chart, a row per fund that moved SOL, the total and the sources. */
export function FlowCardBody({ data, win, onWin, actions, titleId, onClose }: { data: FlowCardData; win: FlowWindow; onWin: (w: FlowWindow) => void; actions?: React.ReactNode; titleId?: string; onClose?: () => void }) {
  const t = data.total[win];
  const net = useCount(t.net);
  const [open, setOpen] = useState<string | null>(null);
  useEffect(() => setOpen(null), [win]);
  const moved = data.funds.filter((x) => x.w[win].moves).sort((a, b) => b.w[win].net - a.w[win].net || b.sol - a.sol);
  const still = data.funds.filter((x) => !x.w[win].moves);
  const max = Math.max(0, ...data.funds.map((x) => Math.abs(x.w[win].net)));
  return (
    <div className="fc-card overflow-hidden">
      <span className="fc-corner top-0 left-0 border-t-2 border-l-2" />
      <span className="fc-corner top-0 right-0 border-t-2 border-r-2" />
      <span className="fc-corner bottom-0 left-0 border-b-2 border-l-2" />
      <span className="fc-corner right-0 bottom-0 border-r-2 border-b-2" />
      <span className="fc-scan" aria-hidden="true" />

      <header className="relative px-4 pt-3.5 sm:px-6">
        <div className="flex items-center gap-3">
          <p className="flex items-center gap-2 text-[12px] tracking-[0.2em] whitespace-nowrap text-muted-foreground">
            <span className="bg-accent px-1.5 font-semibold text-accent-foreground">POT</span>
            FLOW CARD
          </p>
          <div role="group" aria-label="Period" className="ml-auto flex gap-1">
            {WINDOWS.map((w) => (
              <button
                key={w}
                type="button"
                aria-pressed={w === win}
                onClick={() => onWin(w)}
                className={`border px-2.5 py-1 text-[13px] leading-none tracking-wider transition-colors ${w === win ? "border-accent bg-accent font-semibold text-accent-foreground" : "border-border-strong bg-panel-head text-foreground hover:border-accent hover:text-accent"}`}
              >
                {LABEL[w]}
              </button>
            ))}
          </div>
          {onClose ? (
            <button type="button" onClick={onClose} aria-label="Close the flow card" className="border border-border-strong bg-panel-head px-2 py-1 text-[12px] leading-none tracking-wider text-muted-foreground hover:border-accent hover:text-accent">
              ESC
            </button>
          ) : null}
        </div>
        <div className="mt-2.5 flex flex-wrap items-center justify-between gap-x-6 gap-y-2">
          <h2 id={titleId} className="font-sans text-[22px] leading-tight font-medium">
            SOL in and out of {data.funds.length} SOL ETFs
          </h2>
          <span className="fc-late shrink-0">
            <Credit kind="cg" />
          </span>
        </div>
        <p className="mt-1 font-sans text-[12px] leading-4 text-muted-foreground">
          {SPAN[win]} to {stamp(t.to)}, read on Solana. The funds whose addresses held at least 98% of the SOL in their last report, compared on the first daily snapshot after the report or, without one, the latest; each fund&apos;s page shows the date.
        </p>
      </header>

      <section className="relative mt-3 grid items-center gap-x-8 gap-y-3 border-y border-border bg-background/40 px-4 py-3 sm:grid-cols-[minmax(0,1fr)_minmax(0,1.15fr)] sm:px-6">
        <div className="min-w-0">
          <p className="text-[12px] tracking-[0.2em] text-muted-foreground">NET {LABEL[win]}</p>
          <p className={`fc-glow mt-1 text-[clamp(34px,7vw,46px)] leading-none font-medium tracking-tight tabular-nums ${tone(t.net)}`}>
            {signed(net)}
            <span className="ml-2 text-[16px] font-normal tracking-normal text-muted-foreground">SOL</span>
          </p>
          <p className="mt-2 text-[13px] text-foreground tabular-nums">
            {signedUsd(t.usd)} <span className="text-muted-foreground">at the SOL price of each move</span>
          </p>
          <p className="mt-1 text-[12px] text-muted-foreground tabular-nums">
            <span className="text-positive">+{whole(t.in)}</span> in ({f.usd(t.in_usd)}) <span className="text-dim">·</span>{" "}
            <span className="text-negative">-{whole(t.out)}</span> out ({f.usd(t.out_usd)})
          </p>
        </div>
        <Chart key={win} t={t} win={win} />
      </section>

      <div className="relative">
        <p className={`${COLS} hidden pt-2 pb-1.5 text-right text-[12px] leading-none tracking-wider text-muted-foreground sm:grid`}>
          <span className="text-left">FUND</span>
          <span title="How many moves; open one to see the largest with their transactions">MOVES</span>
          <span title="The last close of the fund's shares and its change from the close before">SHARE</span>
          <span>IN</span>
          <span>OUT</span>
          <span>NET SOL</span>
          <span title="Each move at the SOL price of its hour. SOL that came in at a higher price than it left at can leave a plus here beside a net outflow.">USD</span>
        </p>
        <ol key={win}>
          {moved.map((x, i) => (
            <Row key={x.id} x={x} win={win} max={max} i={i} open={open === x.id} onToggle={() => setOpen(open === x.id ? null : x.id)} />
          ))}
        </ol>
        {still.length ? (
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 border-t border-border px-4 py-1.5 text-[12px] text-muted-foreground sm:px-6">
            <span className="font-sans leading-4">No moves in {SPAN[win]}:</span>
            {still.map((x) => (
              <Fund key={x.id} x={x} issuer={false} />
            ))}
          </div>
        ) : null}
        <p className={`${COLS} items-baseline border-t border-accent/50 bg-accent-soft py-2 leading-none tabular-nums`}>
          <span className="text-[13px] font-semibold tracking-wider">TOTAL, {data.funds.length} FUNDS</span>
          <span className="hidden text-right text-[12px] text-muted-foreground sm:block">{f.num(t.moves)}</span>
          <span className="hidden sm:block" />
          <span className="hidden text-right text-[13px] text-positive sm:block">+{whole(t.in)}</span>
          <span className="hidden text-right text-[13px] text-negative sm:block">-{whole(t.out)}</span>
          <span className={`text-right text-[14px] font-semibold ${tone(t.net)}`}>{signed(t.net)}</span>
          <span className="hidden text-right text-[12px] text-muted-foreground sm:block">{signedUsd(t.usd)}</span>
        </p>
      </div>

      <footer className="relative px-4 pt-2.5 pb-3.5 font-sans text-[12px] leading-[17px] text-muted-foreground sm:px-6">
        <p>
          Staking and moves between a fund&apos;s own accounts are not counted. Each move is valued at Coingecko&apos;s SOL price of its hour.
          {t.cg_seen ? (
            <>
              {" "}
              Coingecko&apos;s on-chain wallet transfers report {f.num(t.cg_seen)} of these moves too,{" "}
              <span className="text-foreground">{t.cg_same === t.cg_seen ? "all with the same SOL" : `${f.num(t.cg_same)} of them with the same SOL`}</span>.
            </>
          ) : null}{" "}
          Share prices: Alpha Vantage, last close. Every address is listed on its fund&apos;s page.
        </p>
        {actions ? <div className="flex flex-wrap items-center gap-2 pt-2.5">{actions}</div> : null}
      </footer>
    </div>
  );
}

/** Download, copy and post: the PNG of the window, its link, and a post with the figures. */
function Share({ data, win }: { data: FlowCardData; win: FlowWindow }) {
  const [copied, setCopied] = useState(false);
  const t = data.total[win];
  const path = `/flows/${win}`;
  const url = () => `${window.location.origin}${path}`;
  const text = `SOL ETF flows, last ${SPAN[win]}: ${signed(t.net)} SOL net ${t.net >= 0 ? "into" : "out of"} ${data.funds.length} SOL ETFs, read on Solana (in ${whole(t.in)}, out ${whole(t.out)}).`;
  const btn = "inline-flex items-center gap-1.5 border border-border-strong bg-panel-head px-2.5 py-1 text-[12px] tracking-wider text-foreground uppercase hover:border-accent hover:text-accent";
  return (
    <>
      <a href={`${path}/opengraph-image`} download={`sol-etf-flows-${win}-${t.to.slice(0, 10)}.png`} className={`${btn} border-accent text-accent`}>
        Download PNG
      </a>
      <button
        type="button"
        className={btn}
        onClick={() => {
          navigator.clipboard?.writeText(url()).then(() => {
            setCopied(true);
            setTimeout(() => setCopied(false), 1600);
          });
        }}
      >
        {copied ? "Link copied" : "Copy link"}
      </button>
      <a href={`https://x.com/intent/tweet?text=${encodeURIComponent(text)}&url=${encodeURIComponent(`https://proof-of-treasury.vercel.app${path}`)}`} target="_blank" rel="noopener noreferrer" className={btn}>
        Post on X
      </a>
      <Link href={path} className={`${btn} sm:ml-auto`}>
        Open as page
      </Link>
    </>
  );
}

/** The card on its own page: the window from the address, switched in place. */
export function FlowCardPage({ data, initial }: { data: FlowCardData; initial: FlowWindow }) {
  const [win, setWin] = useState(initial);
  const router = useRouter();
  return (
    <div className="fc-open mx-auto w-full max-w-[880px]">
      <FlowCardBody
        data={data}
        win={win}
        onWin={(w) => {
          setWin(w);
          // a route change, so the tab title and the path above the card follow the window
          router.replace(`/flows/${w}`, { scroll: false });
        }}
        actions={<Share data={data} win={win} />}
      />
    </div>
  );
}

/** The card inside the home page's dialog: loaded when the button is first used (components/flows/flow-card-button.tsx). */
export function FlowCardDialogContent({ data, onClose }: { data: FlowCardData; onClose: () => void }) {
  const [win, setWin] = useState<FlowWindow>("7d");
  return <FlowCardBody data={data} win={win} onWin={setWin} titleId="flow-card-title" onClose={onClose} actions={<Share data={data} win={win} />} />;
}
