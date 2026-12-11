"use client";
import { type ReactNode, useEffect, useRef, useState } from "react";

/** Switches the hero map between scopes; every panel is rendered on the server, only one is shown. */
export function MapTabs({ tabs }: { tabs: { key: string; label: string; summary: ReactNode; body: ReactNode }[] }) {
  const [on, setOn] = useState(tabs[0]?.key);
  const cur = tabs.find((t) => t.key === on) ?? tabs[0];
  // On desktop the map takes the height of the column beside it once, when the page has laid out; after that it keeps
  // it, so a filter or "show more" in the live list does not stretch or squeeze the tiles.
  const root = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = root.current;
    if (!el) return;
    const wide = window.matchMedia("(min-width: 1024px)");
    let width = window.innerWidth;
    // set on the element itself, not through React, so measuring never leaves it unset
    const fix = () => {
      el.style.height = "";
      if (wide.matches) el.style.height = `${el.offsetHeight}px`;
    };
    const onResize = () => {
      if (window.innerWidth === width) return;
      width = window.innerWidth;
      fix();
    };
    if (document.fonts?.ready) document.fonts.ready.then(fix);
    else fix();
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, []);
  return (
    <div ref={root} className="lg:flex lg:h-full lg:flex-col">
      <div className="mb-3 flex flex-wrap items-center gap-x-4 gap-y-2">
        <div role="tablist" aria-label="Holders shown on the map" className="flex gap-1">
          {tabs.map((t) => (
            <button
              key={t.key}
              type="button"
              role="tab"
              id={`map-tab-${t.key}`}
              aria-selected={t.key === cur?.key}
              aria-controls={`map-panel-${t.key}`}
              onClick={() => setOn(t.key)}
              className={`border px-2.5 py-1 text-[12px] tracking-wider uppercase transition-colors ${t.key === cur?.key ? "border-accent bg-accent-soft text-accent" : "border-border text-muted-foreground hover:text-foreground"}`}
            >
              {t.label}
            </button>
          ))}
        </div>
        <p className="font-sans text-[14px] text-muted-foreground">{cur?.summary}</p>
      </div>
      {tabs.map((t) => (
        <div key={t.key} role="tabpanel" id={`map-panel-${t.key}`} aria-labelledby={`map-tab-${t.key}`} hidden={t.key !== cur?.key} className={t.key === cur?.key ? "lg:flex lg:flex-1 lg:flex-col" : undefined}>
          {t.body}
        </div>
      ))}
    </div>
  );
}
