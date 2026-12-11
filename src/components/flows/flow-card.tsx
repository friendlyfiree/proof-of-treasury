"use client";

import Link from "next/link";
import { type CSSProperties, useEffect, useRef, useState } from "react";
import { Credit } from "@/components/cg";
import { Logo } from "@/components/logo";
import type { FlowCardData, FlowCardFund, FlowWindow } from "@/lib/flow-card";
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

/** Net SOL of the 13 funds by hour or day: inflows rise above the line, outflows hang below it. */
function Bars({ bars, win }: { bars: number[]; win: FlowWindow }) {
  const max = Math.max(1, ...bars.map(Math.abs));
  return (
    <div className="flex h-[64px] items-stretch gap-[2px]" role="img" aria-label={`Net SOL by ${win === "24h" ? "hour" : "day"}, ${SPAN[win]}`}>
      {bars.map((v, i) => (
        <span key={i} className="flex min-w-0 flex-1 flex-col">
          <span className="flex flex-1 items-end">{v > 0 ? <span className="fc-col w-full bg-positive/80" style={{ height: `${Math.max(4, (v / max) * 100)}%`, "--i": i } as CSSProperties} /> : null}</span>
          <span className="h-px bg-border-strong" />
          <span className="flex flex-1 items-start">{v < 0 ? <span className="fc-col w-full bg-negative/80" data-neg="" style={{ height: `${Math.max(4, (-v / max) * 100)}%`, "--i": i } as CSSProperties} /> : null}</span>
        </span>
      ))}
    </div>
  );
}

/** "7 Dec 14:02 UTC" */
const when = (ms: number) => {
  const iso = new Date(ms).toISOString();
  return `${f.day(iso).replace(/ \d{4}$/, "")} ${iso.slice(11, 16)} UTC`;
};

function Row({ x, win, max, i, open, onToggle }: { x: FlowCardFund; win: FlowWindow; max: number; i: number; open: boolean; onToggle: () => void }) {
  const w = x.w[win];
  const share = max ? Math.abs(w.net) / max : 0;
  return (
    <li className="fc-row grid grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)] items-center gap-x-3 border-t border-border px-4 py-2 sm:grid-cols-[minmax(0,1.35fr)_88px_92px_92px_minmax(0,1.6fr)] sm:px-6" style={{ "--i": i } as CSSProperties}>
      <span className="flex min-w-0 flex-col gap-1">
        <Link href={x.href} className="flex min-w-0 items-center gap-2 hover:underline">
          <Logo src={x.logo} name={x.issuer} size={18} />
          <span className="shrink-0 text-[13px] font-semibold text-accent">{x.ticker}</span>
          {x.flag ? (
            // eslint-disable-next-line @next/next/no-img-element -- 64 px PNG
            <img src={x.flag.file} alt={`Listed in ${x.flag.code.toUpperCase()}`} title={`Listed in ${x.flag.code.toUpperCase()}`} width={14} height={10} className="h-[10px] w-[14px] shrink-0 rounded-[1px] object-cover" />
          ) : null}
          <span className="min-w-0 truncate font-sans text-[12px] text-muted-foreground">{x.issuer}</span>
        </Link>
        {w.moves ? (
          <button type="button" onClick={onToggle} aria-expanded={open} className="w-fit text-left text-[12px] text-dim hover:text-accent">
            {open ? "▾" : "▸"} {f.count(w.moves, "move")}
            {open ? "" : ", see the largest"}
          </button>
        ) : null}
        {/* under the fund: its share price change on the last trading day */}
        <span className="flex items-baseline gap-1.5 text-[12px] leading-none tabular-nums sm:hidden" title={x.quote ? quoteTitle(x.quote) : "No listing of this fund is quoted"}>
          {x.quote ? (
            <>
              <span className={`font-semibold ${quoteTone(x.quote)}`}>{quoteChange(x.quote)}</span>
              <span className="text-dim">{quotePrice(x.quote)}</span>
            </>
          ) : (
            <span className="text-dim">no quote</span>
          )}
        </span>
      </span>
      <span className="hidden flex-col gap-1 text-right text-[12px] leading-none tabular-nums sm:flex" title={x.quote ? quoteTitle(x.quote) : "No listing of this fund is quoted"}>
        {x.quote ? (
          <>
            <span className={`font-semibold ${quoteTone(x.quote)}`}>{quoteChange(x.quote)}</span>
            <span className="text-dim">
              {quotePrice(x.quote)}
              {x.quote.venue ? ` ${x.quote.venue}` : ""}
            </span>
          </>
        ) : (
          <span className="text-dim">no quote</span>
        )}
      </span>
      <span className={`hidden text-right text-[13px] tabular-nums sm:block ${Math.round(w.in) ? "text-positive" : "text-dim"}`}>{Math.round(w.in) ? `+${whole(w.in)}` : "0"}</span>
      <span className={`hidden text-right text-[13px] tabular-nums sm:block ${Math.round(w.out) ? "text-negative" : "text-dim"}`}>{Math.round(w.out) ? `-${whole(w.out)}` : "0"}</span>
      <span className="flex min-w-0 flex-col items-stretch gap-1">
        <span className="flex items-baseline justify-end gap-2 tabular-nums">
          <span className={`text-[14px] font-semibold ${tone(w.net)}`}>{w.moves ? signed(w.net) : "no moves"}</span>
          {w.moves ? <span className="hidden w-[64px] text-right text-[12px] text-muted-foreground sm:inline">{signedUsd(w.usd)}</span> : null}
        </span>
        {/* the net against the largest net of the window: right of the line in, left of it out */}
        <span className="relative h-[6px] bg-muted" aria-hidden="true">
          <span className="absolute inset-y-0 left-1/2 w-px bg-border-strong" />
          {w.moves && Math.round(w.net) !== 0 ? (
            <span
              className={`fc-bar absolute inset-y-0 ${w.net > 0 ? "left-1/2 origin-left bg-positive" : "right-1/2 origin-right bg-negative"}`}
              style={{ width: `${Math.max(1.5, share * 50)}%`, "--i": i } as CSSProperties}
            />
          ) : null}
        </span>
      </span>
      {open ? (
        // the largest moves behind the row, each with its transaction on Solscan
        <ul className="col-span-2 mt-2 space-y-1 border-l-2 border-accent/50 pl-3 text-[12px] tabular-nums sm:col-span-5">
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

/** The card itself: a headline net, the chart, a row per fund, the total and the sources. */
export function FlowCardBody({ data, win, onWin, actions, titleId, onClose }: { data: FlowCardData; win: FlowWindow; onWin: (w: FlowWindow) => void; actions?: React.ReactNode; titleId?: string; onClose?: () => void }) {
  const t = data.total[win];
  const net = useCount(t.net);
  const [open, setOpen] = useState<string | null>(null);
  useEffect(() => setOpen(null), [win]);
  const sorted = [...data.funds].sort((a, b) => b.w[win].net - a.w[win].net || b.sol - a.sol);
  const lead = [...data.funds].sort((a, b) => Math.abs(b.w[win].net) - Math.abs(a.w[win].net))[0];
  const max = Math.max(0, ...data.funds.map((x) => Math.abs(x.w[win].net)));
  const solChange = t.sol_from && t.sol_to ? t.sol_to / t.sol_from - 1 : null;
  return (
    <div className="fc-card overflow-hidden">
      <span className="fc-corner top-0 left-0 border-t-2 border-l-2" />
      <span className="fc-corner top-0 right-0 border-t-2 border-r-2" />
      <span className="fc-corner bottom-0 left-0 border-b-2 border-l-2" />
      <span className="fc-corner right-0 bottom-0 border-r-2 border-b-2" />
      <span className="fc-scan" aria-hidden="true" />

      <header className="relative px-4 pt-4 sm:px-6 sm:pt-5">
        <div className="flex items-center justify-between gap-3">
          <p className="flex items-center gap-2 text-[12px] tracking-[0.2em] text-muted-foreground">
            <span className="bg-accent px-1.5 font-semibold text-accent-foreground">POT</span>
            FLOW CARD
          </p>
          {onClose ? (
            <button type="button" onClick={onClose} aria-label="Close the flow card" className="border border-border-strong bg-panel-head px-2 py-0.5 text-[12px] tracking-wider text-muted-foreground hover:border-accent hover:text-accent">
              ESC
            </button>
          ) : null}
        </div>
        <div className="mt-2 flex flex-wrap items-end justify-between gap-x-6 gap-y-3">
          <div className="min-w-0">
            <h2 id={titleId} className="font-sans text-[22px] leading-tight font-medium sm:text-[26px]">
              SOL in and out of {data.funds.length} SOL ETFs
            </h2>
            <p className="mt-1 max-w-[46ch] font-sans text-[13px] text-muted-foreground">
              The funds whose Solana addresses hold 98% or more of what they report, so their moves on-chain are the fund&apos;s own.
            </p>
          </div>
          <span className="fc-late shrink-0">
            <Credit kind="cg" />
          </span>
        </div>
      </header>

      <div className="relative mt-4 flex flex-wrap items-center justify-between gap-3 px-4 sm:px-6">
        <div role="group" aria-label="Period" className="flex gap-1">
          {WINDOWS.map((w) => (
            <button
              key={w}
              type="button"
              aria-pressed={w === win}
              onClick={() => onWin(w)}
              className={`border px-3 py-1 text-[13px] tracking-wider transition-colors ${w === win ? "border-accent bg-accent font-semibold text-accent-foreground" : "border-border-strong bg-panel-head text-foreground hover:border-accent hover:text-accent"}`}
            >
              {LABEL[w]}
            </button>
          ))}
        </div>
        <p className="text-[12px] text-muted-foreground tabular-nums">
          {SPAN[win]} to {stamp(t.to)}, read on Solana
        </p>
      </div>

      <section className="relative mt-4 grid gap-4 border-y border-border bg-background/40 px-4 py-4 sm:grid-cols-[minmax(0,1fr)_minmax(0,1.15fr)] sm:px-6">
        <div className="min-w-0">
          <p className="text-[12px] tracking-[0.2em] text-muted-foreground">NET {LABEL[win]}</p>
          <p className={`fc-glow mt-1 text-[clamp(34px,7vw,52px)] leading-none font-medium tracking-tight tabular-nums ${tone(t.net)}`}>
            {signed(net)}
            <span className="ml-2 text-[16px] font-normal tracking-normal text-muted-foreground">SOL</span>
          </p>
          <p className="mt-2 text-[13px] text-foreground tabular-nums">
            {signedUsd(t.usd)} <span className="text-muted-foreground">at the SOL price of each move</span>
          </p>
          <p className="mt-2 text-[12px] text-muted-foreground tabular-nums">
            <span className="text-positive">+{whole(t.in)}</span> in ({f.usd(t.in_usd)}) <span className="text-dim">·</span>{" "}
            <span className="text-negative">-{whole(t.out)}</span> out ({f.usd(t.out_usd)}) <span className="text-dim">·</span> {f.count(t.moves, "move")}
          </p>
          {lead && Math.round(lead.w[win].net) !== 0 ? (
            <p className="fc-late mt-3 flex items-center gap-2 text-[12px] text-muted-foreground">
              <span className="tracking-[0.14em]">LARGEST</span>
              <Logo src={lead.logo} name={lead.issuer} size={16} />
              <span className="font-semibold text-accent">{lead.ticker}</span>
              <span className={`font-semibold tabular-nums ${tone(lead.w[win].net)}`}>{signed(lead.w[win].net)} SOL</span>
              <span className="tabular-nums">({signedUsd(lead.w[win].usd)})</span>
            </p>
          ) : null}
        </div>
        <div className="min-w-0">
          <Bars key={win} bars={t.bars} win={win} />
          <p className="mt-1.5 flex justify-between text-[12px] text-dim tabular-nums">
            <span>{win === "24h" ? clock(t.from) : f.day(t.from)}</span>
            <span>net by {win === "24h" ? "hour" : "day"}</span>
            <span>{win === "24h" ? clock(t.to) : f.day(t.to)}</span>
          </p>
        </div>
      </section>

      <div className="relative">
        <p className="hidden grid-cols-[minmax(0,1.35fr)_88px_92px_92px_minmax(0,1.6fr)] gap-x-3 px-4 pt-3 pb-1.5 text-[12px] tracking-wider text-muted-foreground sm:grid sm:px-6">
          <span>FUND</span>
          <span className="text-right" title="The last close of the fund's shares and its change from the close before">SHARE</span>
          <span className="text-right">IN</span>
          <span className="text-right">OUT</span>
          <span className="text-right">NET SOL</span>
        </p>
        <ol key={win}>
          {sorted.map((x, i) => (
            <Row key={x.id} x={x} win={win} max={max} i={i} open={open === x.id} onToggle={() => setOpen(open === x.id ? null : x.id)} />
          ))}
        </ol>
        <p className="grid grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)] items-baseline gap-x-3 border-t border-accent/50 bg-accent-soft px-4 py-2.5 tabular-nums sm:grid-cols-[minmax(0,1.35fr)_88px_92px_92px_minmax(0,1.6fr)] sm:px-6">
          <span className="text-[13px] font-semibold tracking-wider">TOTAL, {data.funds.length} FUNDS</span>
          <span className="hidden sm:block" />
          <span className="hidden text-right text-[13px] text-positive sm:block">+{whole(t.in)}</span>
          <span className="hidden text-right text-[13px] text-negative sm:block">-{whole(t.out)}</span>
          <span className={`text-right text-[15px] font-semibold ${tone(t.net)}`}>
            {signed(t.net)} <span className="hidden text-[12px] font-normal text-muted-foreground sm:inline">{signedUsd(t.usd)}</span>
          </span>
        </p>
      </div>

      <footer className="relative space-y-1.5 px-4 pt-3 pb-4 font-sans text-[12px] text-muted-foreground sm:px-6">
        <p>
          Moves between a fund&apos;s own wallets and stake accounts, and staking itself, are not counted. Each move is valued at Coingecko&apos;s SOL price of its hour
          {data.sol_usd ? (
            <>
              ; SOL is <span className="text-foreground tabular-nums">{f.usd(data.sol_usd, "detailed")}</span>
              {solChange !== null ? (
                <>
                  , <span className={`tabular-nums ${pctTone(solChange)}`}>{f.pct(solChange, { signed: true, decimals: 1 })}</span> over {SPAN[win]}
                </>
              ) : null}
            </>
          ) : null}
          .
        </p>
        {t.cg_seen ? (
          <p>
            Coingecko&apos;s on-chain wallet transfers report {f.num(t.cg_seen)} of these moves too:{" "}
            <span className="text-foreground">{t.cg_same === t.cg_seen ? `all ${f.num(t.cg_same)} show the same SOL` : `${f.num(t.cg_same)} show the same SOL`}</span>.
          </p>
        ) : null}
        <p>Share prices: Alpha Vantage, the last close and its change from the close before. Fund addresses: our attribution, every address listed on the fund&apos;s page.</p>
        {actions ? <div className="flex flex-wrap items-center gap-2 pt-2">{actions}</div> : null}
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
  return (
    <div className="fc-open mx-auto w-full max-w-[920px]">
      <FlowCardBody
        data={data}
        win={win}
        onWin={(w) => {
          setWin(w);
          window.history.replaceState(null, "", `/flows/${w}`);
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
