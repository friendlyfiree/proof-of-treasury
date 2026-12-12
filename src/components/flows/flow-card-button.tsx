"use client";

import dynamic from "next/dynamic";
import { useCallback, useEffect, useRef, useState } from "react";
import type { FlowCardData } from "@/lib/flow-card";
import * as f from "@/lib/format";

// The home page's button for the flow card. The card itself loads the first time it is wanted (or when the pointer
// comes near the button), so the page's first load carries only this button.
export const FLOW_CARD_EVENT = "pot:flowcard";
const load = () => import("@/components/flows/flow-card");
const Content = dynamic(() => load().then((m) => m.FlowCardDialogContent), { ssr: false, loading: () => <div className="fc-card h-[70vh]" aria-busy="true" /> });

const signed = (n: number) => {
  const r = Math.round(n);
  return r === 0 ? "0" : `${r > 0 ? "+" : "-"}${f.num(Math.abs(r))}`;
};

export function FlowCardButton({ data }: { data: FlowCardData }) {
  const ref = useRef<HTMLDialogElement>(null);
  const [open, setOpen] = useState(false);

  const show = useCallback(() => {
    const d = ref.current;
    if (!d || d.open) return;
    setOpen(true);
    d.showModal();
    document.documentElement.style.overflow = "hidden";
  }, []);
  const close = () => ref.current?.close();

  useEffect(() => {
    const onEvent = () => show();
    window.addEventListener(FLOW_CARD_EVENT, onEvent);
    if (window.location.hash === "#flows") show();
    return () => {
      window.removeEventListener(FLOW_CARD_EVENT, onEvent);
      // a fund link inside the card leaves the page: the page scrolls again
      document.documentElement.style.overflow = "";
    };
  }, [show]);

  return (
    <>
      <button
        type="button"
        onClick={show}
        onPointerEnter={() => void load()}
        onFocus={() => void load()}
        className="group relative flex w-full items-center gap-3 overflow-hidden border border-accent bg-accent-soft px-3 py-2 text-left transition-colors hover:bg-accent hover:text-accent-foreground"
      >
        <span className="flex size-7 shrink-0 items-center justify-center bg-accent text-[13px] font-semibold text-accent-foreground group-hover:bg-accent-foreground group-hover:text-accent" aria-hidden="true">
          ▶
        </span>
        <span className="min-w-0 flex-1">
          <span className="block text-[14px] font-semibold text-accent group-hover:text-accent-foreground">Flow card: SOL in and out of {data.funds.length} SOL ETFs</span>
          <span className="flex flex-wrap gap-x-3 font-sans text-[12px] text-muted-foreground group-hover:text-accent-foreground">
            <span>Net SOL, read on Solana:</span>
            {(["24h", "7d", "30d"] as const).map((w) => (
              <span key={w} className="whitespace-nowrap tabular-nums">
                {w.toUpperCase()}{" "}
                <span className={`font-semibold group-hover:text-accent-foreground ${data.total[w].net < 0 ? "text-negative" : "text-positive"}`}>{signed(data.total[w].net)}</span>
              </span>
            ))}
          </span>
        </span>
        <span className="hidden shrink-0 text-[12px] tracking-wider text-accent group-hover:text-accent-foreground sm:block">OPEN</span>
      </button>
      <dialog
        ref={ref}
        aria-label={`Flow card: SOL in and out of ${data.funds.length} SOL ETFs`}
        className={`fc-dialog w-[min(880px,calc(100vw-16px))] ${open ? "fc-open" : ""}`}
        onClose={() => {
          setOpen(false);
          document.documentElement.style.overflow = "";
        }}
        onClick={(e) => {
          if (e.target === e.currentTarget) close();
        }}
      >
        {open ? (
          <div className="max-h-[calc(100dvh-16px)] overflow-y-auto">
            <Content data={data} onClose={close} />
          </div>
        ) : null}
      </dialog>
    </>
  );
}
