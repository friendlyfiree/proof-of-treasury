"use client";

import { type ReactNode, useEffect, useRef, useState } from "react";
import { flushSync } from "react-dom";
import { Credit, type CreditKind } from "@/components/cg";
import { TAB_EVENT } from "@/lib/keys";
import { type SourceId, dataSource } from "@/lib/sources";

/** A tab button: the open one solid amber like the range keys of the flows, the others framed and readable, so both look pressable. */
export const tabClass = (on: boolean) =>
  `border px-2.5 py-1 text-[12px] font-semibold tracking-wider uppercase transition-colors ${on ? "border-accent bg-accent text-accent-foreground" : "border-border-strong bg-panel-head text-foreground hover:border-accent hover:text-accent"}`;

export type PanelTab = {
  /** the anchor that opens this tab, as in /staking#ctrl */
  id: string;
  /** the code on the panel while this tab is open; typed in the command line, it opens the tab */
  code: string;
  label: ReactNode;
  title: string;
  meta?: ReactNode;
  credit?: CreditKind | CreditKind[];
  source?: SourceId[];
  body: ReactNode;
};

/**
 * A Panel that holds several tables of one kind, one shown at a time. Each tab keeps its own code, title, credit and anchor,
 * so a link or a typed code opens the right tab. Every tab is rendered on the server.
 */
export function TabbedPanel({ tabs, label, i = 0, className = "" }: { tabs: PanelTab[]; label: string; i?: number; className?: string }) {
  const [on, setOn] = useState(tabs[0].id);
  const cur = tabs.find((t) => t.id === on) ?? tabs[0];
  const base = tabs[0].id;
  const box = useRef<HTMLElement>(null);
  const ids = tabs.map((t) => t.id).join(" ");
  const codes = tabs.map((t) => t.code).join(" ");

  useEffect(() => {
    const list = ids.split(" ");
    const ring = () => {
      const el = box.current;
      if (!el) return;
      el.classList.remove("ring-once");
      void el.offsetWidth; // restarts the ring when the same panel is opened again
      el.classList.add("ring-once");
    };
    // a link to one of the tabs: /treasuries#chains-governments
    const fromHash = () => {
      const id = decodeURIComponent(location.hash.slice(1));
      if (!list.includes(id)) return;
      setOn(id);
      if (id !== base) setTimeout(ring, 60);
    };
    // the command line asks for a code before it rings the panel
    const fromCode = (e: Event) => {
      const at = codes.split(" ").indexOf((e as CustomEvent<string>).detail);
      if (at >= 0) flushSync(() => setOn(list[at]));
    };
    fromHash();
    window.addEventListener("hashchange", fromHash);
    window.addEventListener(TAB_EVENT, fromCode);
    return () => {
      window.removeEventListener("hashchange", fromHash);
      window.removeEventListener(TAB_EVENT, fromCode);
    };
  }, [ids, codes, base]);

  return (
    <section
      ref={box}
      id={base}
      data-code={cur.code}
      data-codes={codes}
      data-source={cur.source?.length ? dataSource(cur.source) : undefined}
      aria-label={cur.title}
      className={`rise flex min-w-0 flex-col border border-border bg-card scroll-mt-32 ${className}`}
      style={{ ["--i" as string]: i }}
    >
      {/* the other tabs' anchors, so a link to any of them lands on this panel */}
      {tabs.slice(1).map((t) => (
        <span key={t.id} id={t.id} aria-hidden="true" className="block scroll-mt-32" />
      ))}
      <header className="flex min-h-8 shrink-0 flex-wrap items-center justify-between gap-x-3 border-b border-border bg-panel-head pr-3">
        <div className="flex min-w-0 items-stretch gap-2.5">
          <span className="flex min-h-8 shrink-0 items-center bg-accent px-2 text-[12px] font-semibold tracking-wider text-accent-foreground">{cur.code}</span>
          <h2 className="min-w-0 self-center py-1.5 text-[12px] leading-snug font-medium uppercase tracking-[0.14em] text-foreground sm:truncate sm:py-0">{cur.title}</h2>
        </div>
        {cur.meta ? <div className="ml-auto max-w-full py-1 pl-3 text-[12px] leading-snug uppercase tracking-wider text-muted-foreground sm:truncate sm:py-0">{cur.meta}</div> : null}
      </header>
      <div role="tablist" aria-label={label} className="flex shrink-0 flex-wrap gap-1.5 border-b border-border px-3 py-2 text-[12px]">
        {tabs.map((t) => (
          <button
            key={t.id}
            type="button"
            role="tab"
            id={`${base}-tab-${t.id}`}
            aria-selected={t.id === cur.id}
            aria-controls={`${base}-panel-${t.id}`}
            onClick={() => setOn(t.id)}
            className={tabClass(t.id === cur.id)}
          >
            {t.label}
          </button>
        ))}
      </div>
      {tabs.map((t) => (
        <div key={t.id} role="tabpanel" id={`${base}-panel-${t.id}`} aria-labelledby={`${base}-tab-${t.id}`} hidden={t.id !== cur.id} className="min-w-0 flex-1">
          {t.body}
        </div>
      ))}
      {cur.credit ? (
        <footer className="flex shrink-0 justify-end border-t border-border px-3 py-2">
          <Credit kind={cur.credit} className="justify-end" />
        </footer>
      ) : null}
    </section>
  );
}
