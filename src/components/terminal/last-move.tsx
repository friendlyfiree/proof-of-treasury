"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { type FeedEvent, type LastMoveInfo, UNIT, agoLong, holderKey } from "@/lib/feed";
import * as f from "@/lib/format";

const SIDE: Record<FeedEvent["type"], string> = { IN: "text-positive", OUT: "text-negative", STAKE: "text-foreground", UNSTAKE: "text-muted-foreground" };

/** The ticker's fixed first cell: the newest move of any fund or company, kept current by the live feed or one live check. */
export function LastMove({ initial, names }: { initial: LastMoveInfo; names: Record<string, { who: string; href: string }> }) {
  const [last, setLast] = useState(initial);
  const [now, setNow] = useState<number | null>(null);

  useEffect(() => {
    const onLast = (e: Event) => setLast((l) => ((e as CustomEvent<LastMoveInfo>).detail.time >= l.time ? (e as CustomEvent<LastMoveInfo>).detail : l));
    window.addEventListener("pot:last", onLast);
    // pages without the live feed ask once
    if (!document.getElementById("live")) {
      fetch("/api/live")
        .then((r) => (r.ok ? (r.json() as Promise<{ events: FeedEvent[] }>) : null))
        .then((body) => {
          const e = body?.events.find((x) => names[holderKey(x)]);
          if (e) setLast((l) => (e.time > l.time ? { ...names[holderKey(e)], type: e.type, amount: `${f.sol(e.amount)} ${UNIT[e.coin] ?? e.coin}`, time: e.time } : l));
        })
        .catch(() => {});
    }
    const tick = setInterval(() => setNow(Date.now()), 1000);
    setNow(Date.now());
    return () => {
      window.removeEventListener("pot:last", onLast);
      clearInterval(tick);
    };
  }, [names]);

  return (
    <Link href={last.href} prefetch={false} data-source="rpc-signatures rpc-transaction evm-transfers esplora registry" className="relative z-10 hidden shrink-0 items-center gap-2 border-r border-border-strong bg-[#050607] px-3 hover:underline sm:flex" aria-live="polite">
      <span className="live-dot inline-block size-1.5 rounded-full bg-positive" aria-hidden />
      <span className="tracking-wider text-muted-foreground">LAST MOVE</span>
      <span className="font-semibold text-accent">{last.who}</span>
      <span className={`tracking-wider ${SIDE[last.type]}`}>{last.type}</span>
      <span className="tabular-nums text-foreground">{last.amount}</span>
      <span className="tabular-nums text-muted-foreground">{now ? `${agoLong(now - last.time)} AGO` : ""}</span>
    </Link>
  );
}
