"use client";

import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { Logo } from "@/components/logo";
import { useLeaders, useProduction } from "@/lib/block-stats";
import * as f from "@/lib/format";
import { useSlot } from "@/lib/slot-stream";

export type TapeValidator = {
  identity: string;
  vote: string;
  name: string | null;
  logo: string | null;
  flag: { code: string; file: string | null } | null;
  funds: { id: string; name: string; logo: string | null; sol: number }[];
};

const WINDOW = 4; // a leader makes 4 consecutive slots
const PX = 10; // pixels per slot
const NOW_AT = 0.2; // where now sits on the tape, as a share of its width
const CHECK_AFTER = 12; // slots after a window ends before its blocks are looked up
const LOOK_BACK = 600; // windows older than this many slots are not looked up
const BLOCK_URLS = ["https://solana-rpc.publicnode.com", "/api/rpc"];
const REDUCE = "(prefers-reduced-motion: reduce)";

const watchMotion = (cb: () => void) => {
  const m = window.matchMedia(REDUCE);
  m.addEventListener("change", cb);
  return () => m.removeEventListener("change", cb);
};

/** The slots of a range that have a confirmed block, from a public endpoint or the site's own proxy. */
async function blocksIn(start: number, end: number): Promise<Set<number> | null> {
  for (const url of BLOCK_URLS) {
    try {
      const body = JSON.stringify({ jsonrpc: "2.0", id: 1, method: "getBlocks", params: [start, end, { commitment: "confirmed" }] });
      const res = await fetch(url, { method: "POST", headers: { "content-type": "application/json" }, body, signal: AbortSignal.timeout(5_000) });
      const j = (await res.json()) as { result?: unknown };
      if (Array.isArray(j.result)) return new Set(j.result as number[]);
    } catch {
      // the next endpoint
    }
  }
  return null;
}

const solscanBlock = (slot: number) => `https://solscan.io/block/${slot}`;

/** The BLK panel: leader windows streaming past, the funds' validators' windows in amber, and the epoch's counters. */
export function BlockTape({ validators }: { validators: TapeValidator[] }) {
  const root = useRef<HTMLDivElement>(null);
  const [visible, setVisible] = useState(false);
  const [width, setWidth] = useState(0);
  useEffect(() => {
    const el = root.current;
    if (!el) return;
    const io = new IntersectionObserver(([e]) => setVisible(e.isIntersecting), { rootMargin: "120px" });
    const ro = new ResizeObserver(([e]) => setWidth(Math.round(e.contentRect.width)));
    io.observe(el);
    ro.observe(el);
    return () => {
      io.disconnect();
      ro.disconnect();
    };
  }, []);
  const still = useSyncExternalStore(watchMotion, () => window.matchMedia(REDUCE).matches, () => false);
  const slot = useSlot(visible);
  const sched = useLeaders(visible);
  const prod = useProduction(visible);
  const byId = useMemo(() => new Map(validators.map((v) => [v.identity, v])), [validators]);

  // first slot of each fund validator window -> its identity
  const windows = useMemo(() => {
    const m = new Map<number, string>();
    if (sched) for (const [id, l] of Object.entries(sched.leaders)) for (const w of l.windows) m.set(sched.first_slot + w, id);
    return m;
  }, [sched]);
  const starts = useMemo(() => [...windows.keys()].sort((a, b) => a - b), [windows]);

  // how long a slot takes, measured on the stream (400 ms until it has seen enough)
  const pace = useRef<{ slot: number; t: number } | null>(null);
  const [slotMs, setSlotMs] = useState(400);
  useEffect(() => {
    if (slot === null) return;
    const t = performance.now();
    const p = pace.current;
    if (!p || slot < p.slot) pace.current = { slot, t };
    else if (slot - p.slot >= 40) {
      setSlotMs((t - p.t) / (slot - p.slot));
      pace.current = { slot, t };
    }
  }, [slot]);

  // blocks made in each fund window that has passed: looked up a few seconds after it ends
  const [made, setMade] = useState<Map<number, boolean[]>>(() => new Map());
  const latest = useRef({ slot, made });
  latest.current = { slot, made };
  useEffect(() => {
    if (!visible || !starts.length) return;
    let busy = false;
    const tick = async () => {
      const { slot: s, made: known } = latest.current;
      if (busy || s === null) return;
      const due = starts.filter((w) => w + WINDOW + CHECK_AFTER <= s && w > s - LOOK_BACK && !known.has(w));
      if (!due.length) return;
      busy = true;
      const got = await blocksIn(due[0], due[due.length - 1] + WINDOW - 1);
      busy = false;
      if (!got) return;
      setMade((prev) => {
        const next = new Map(prev);
        for (const w of due) next.set(w, Array.from({ length: WINDOW }, (_, i) => got.has(w + i)));
        return next;
      });
    };
    void tick();
    const id = setInterval(tick, 3_000);
    return () => clearInterval(id);
  }, [visible, starts]);

  const [hover, setHover] = useState<number | null>(null);

  // where the tape sits: with motion, now stays put and the windows move; without, the windows stay and now walks
  // across them, a page at a time
  const nowX = Math.round(width * NOW_AT);
  const ahead = Math.max(WINDOW, Math.floor((width - nowX) / PX));
  const page = Math.max(WINDOW, Math.floor((ahead * 0.75) / WINDOW) * WINDOW);
  const anchor = slot === null ? null : still ? slot - (slot % page) : slot;
  const cells: number[] = [];
  if (anchor !== null && width) {
    const first = Math.floor((anchor - Math.ceil(nowX / PX)) / WINDOW) * WINDOW - WINDOW;
    for (let w = first; w <= anchor + ahead + WINDOW; w += WINDOW) cells.push(w);
  }
  const x = (s: number) => (s - (anchor ?? 0)) * PX + nowX;

  // counters
  const nextIdx = slot === null ? -1 : starts.findIndex((w) => w + WINDOW > slot);
  const next = nextIdx >= 0 ? starts[nextIdx] : null;
  const nextV = next !== null ? byId.get(windows.get(next)!) : undefined;
  const live = next !== null && slot !== null && next <= slot;
  const funds = prod ? Object.values(prod.funds).reduce((a, v) => ({ due: a.due + v.leader_slots, made: a.made + v.produced }), { due: 0, made: 0 }) : null;
  const scheduled = sched ? starts.length * WINDOW : null;
  const skip = funds && funds.due ? 1 - funds.made / funds.due : null;
  const netSkip = prod && prod.network.leader_slots ? 1 - prod.network.produced / prod.network.leader_slots : null;
  const kpis = [
    {
      l: "Next fund block",
      v: next === null || slot === null ? "--" : live ? "Now" : `in ${(((next - slot) * slotMs) / 1000).toFixed(1)} s`,
      note: nextV ? (nextV.name ?? f.shortAddress(nextV.vote)) : "fund validators' next leader window",
    },
    {
      l: "Made this epoch",
      v: funds ? `${f.num(funds.made)} of ${f.num(funds.due)}` : "--",
      note: scheduled !== null && sched ? `${f.num(scheduled)} slots scheduled in epoch ${sched.epoch}` : "blocks due so far",
    },
    { l: "Skip rate", v: skip === null ? "--" : f.pct(skip, { decimals: 2 }), note: netSkip === null ? "of the slots they led" : `network ${f.pct(netSkip, { decimals: 2 })}` },
    {
      l: "Share of slots",
      v: scheduled !== null && sched ? f.pct(scheduled / sched.slots_in_epoch, { decimals: 1 }) : "--",
      note: `led by the ${validators.length} validators the funds use`,
    },
  ];

  const tip = hover !== null ? byId.get(windows.get(hover) ?? "") : undefined;
  const tipMade = hover !== null ? made.get(hover) : undefined;
  const tipState =
    hover === null || slot === null
      ? ""
      : hover > slot
        ? `Leads in ${(((hover - slot) * slotMs) / 1000).toFixed(1)} s`
        : hover + WINDOW > slot
          ? "Leading now"
          : tipMade
            ? `Made ${tipMade.filter(Boolean).length} of ${WINDOW} blocks${tipMade.every(Boolean) ? "" : `, skipped ${tipMade.filter((b) => !b).length}`}`
            : "Blocks being confirmed";

  return (
    <div ref={root}>
      {/* each counter on two lines: its label, then the figure with its note beside it */}
      <dl className="grid grid-cols-2 border-b border-border sm:grid-cols-4 sm:divide-x sm:divide-border">
        {kpis.map((k) => (
          <div key={k.l} className="min-w-0 px-3 py-1.5">
            <dt className="truncate text-[12px] uppercase tracking-[0.14em] text-muted-foreground">{k.l}</dt>
            <dd className="flex min-w-0 items-baseline gap-2">
              <span className="shrink-0 text-[15px] tabular-nums">{k.v}</span>
              <span className="min-w-0 truncate text-[12px] text-dim" title={k.note}>
                {k.note}
              </span>
            </dd>
          </div>
        ))}
      </dl>
      <div className="relative h-[66px] overflow-x-clip" aria-label="Leader windows around the current slot" role="group">
        {anchor === null ? <p className="px-3 py-5 text-[12px] text-muted-foreground">Waiting for the newest slot from Solana mainnet...</p> : null}
        {cells.map((w) => {
          const id = windows.get(w);
          const v = id ? byId.get(id) : undefined;
          const style = { transform: `translateX(${x(w)}px)`, transition: still ? undefined : "transform 240ms linear" };
          if (!v) {
            const unknown = !sched || w < sched.first_slot || w >= sched.first_slot + sched.slots_in_epoch;
            return (
              <span key={w} aria-hidden="true" className="absolute top-[29px] left-0 flex h-2.5 w-[38px] justify-center" style={style}>
                <span className={`h-full w-0.5 ${unknown ? "bg-border/50" : "bg-border"}`} />
              </span>
            );
          }
          const blocks = made.get(w);
          const past = slot !== null && w + WINDOW <= slot;
          const now = slot !== null && w <= slot && slot < w + WINDOW;
          const missed = blocks?.every((b) => !b);
          const tone = now
            ? "border-accent bg-accent/25 shadow-[0_0_0_1px_var(--accent)]"
            : !past
              ? "border-accent/60 bg-accent-soft"
              : !blocks
                ? "border-accent/40 bg-accent-soft"
                : missed
                  ? "border-negative/80 bg-negative/10"
                  : "border-accent bg-accent";
          const label = `${v.name ?? f.shortAddress(v.vote)}, slots ${f.num(w)} to ${f.num(w + WINDOW - 1)}, staked by ${v.funds.map((fd) => fd.name).join(", ")}`;
          // funds of one issuer share a logo: each logo once, two at most
          const marks = [...new Map(v.funds.map((fd) => [fd.logo ?? fd.id, fd])).values()];
          return (
            <a
              key={w}
              href={past || now ? solscanBlock(blocks ? w + Math.max(0, blocks.indexOf(true)) : w) : `https://solscan.io/account/${v.vote}`}
              target="_blank"
              rel="noreferrer"
              aria-label={label}
              onMouseEnter={() => setHover(w)}
              onMouseLeave={() => setHover(null)}
              onFocus={() => setHover(w)}
              onBlur={() => setHover(null)}
              className={`absolute top-1.5 left-0 flex h-[54px] w-[38px] flex-col items-center gap-1 rounded-[3px] border pt-1 outline-offset-2 ${tone}`}
              style={style}
            >
              <span className="relative">
                <Logo src={v.logo} name={v.name ?? "?"} size={18} />
                {v.flag?.file ? (
                  // eslint-disable-next-line @next/next/no-img-element -- 64 px PNG
                  <img data-src={v.flag.file} alt="" width={10} height={7} className="absolute -right-1.5 -bottom-1 h-[7px] w-[10px] rounded-[1px] object-cover ring-1 ring-black/40" />
                ) : null}
              </span>
              <span className="flex h-2.5 items-center gap-0.5">
                {marks.slice(0, 2).map((fd) => (
                  <Logo key={fd.id} src={fd.logo} name={fd.name} size={10} />
                ))}
                {marks.length > 2 ? <span aria-hidden="true" className={`text-[9px] leading-none ${past && blocks && !missed ? "text-accent-foreground" : "text-muted-foreground"}`}>+</span> : null}
              </span>
              <span className="mt-auto mb-1 flex gap-0.5" aria-hidden="true">
                {Array.from({ length: WINDOW }, (_, i) => (
                  <span
                    key={i}
                    className={`h-[3px] w-[5px] ${!blocks ? (slot !== null && w + i < slot ? "bg-accent/50" : "bg-border") : blocks[i] ? (missed ? "bg-accent" : "bg-accent-foreground/70") : "bg-negative"}`}
                  />
                ))}
              </span>
            </a>
          );
        })}
        {anchor !== null ? (
          <span aria-hidden="true" className="pointer-events-none absolute top-0 bottom-0 w-px bg-foreground/60" style={{ transform: `translateX(${x(slot!)}px)`, transition: still ? undefined : "transform 240ms linear" }}>
            <span className="absolute top-0 left-1 text-[10px] tracking-wider text-muted-foreground">NOW</span>
          </span>
        ) : null}
        {tip && hover !== null ? (
          <div
            role="tooltip"
            className="pointer-events-none absolute top-1 z-10 w-[260px] border border-border-strong bg-panel-head px-3 py-2 text-[12px] shadow-lg"
            style={{ left: Math.min(Math.max(0, x(hover) + 46), Math.max(0, width - 264)) }}
          >
            <div className="flex items-center gap-1.5 font-sans text-[13px] text-foreground">
              <Logo src={tip.logo} name={tip.name ?? "?"} size={14} />
              <span className="truncate">{tip.name ?? "No public name"}</span>
              {tip.flag ? <span className="ml-auto text-[12px] uppercase tracking-wider text-muted-foreground">{tip.flag.code}</span> : null}
            </div>
            <div className="mt-0.5 text-muted-foreground tabular-nums">
              Slots {f.num(hover)} to {f.num(hover + WINDOW - 1)}
            </div>
            <div className="mt-1 text-foreground">{tipState}</div>
            <ul className="mt-1.5 space-y-0.5 border-t border-border pt-1.5">
              {tip.funds.map((fd) => (
                <li key={fd.id} className="flex items-center gap-1.5">
                  <Logo src={fd.logo} name={fd.name} size={12} />
                  <span className="truncate">{fd.name}</span>
                  <span className="ml-auto text-muted-foreground tabular-nums">{f.sol(fd.sol)} SOL</span>
                </li>
              ))}
            </ul>
          </div>
        ) : null}
      </div>
    </div>
  );
}
