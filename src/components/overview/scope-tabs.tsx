"use client";
import { type ReactNode, useState } from "react";

/** One list in a few scopes, the first one open: every scope is rendered on the server, only one is shown. */
export function ScopeTabs({ title, label, className, tabs }: { title: ReactNode; label: string; className: string; tabs: { key: string; label: string; hint?: string; meta?: ReactNode; body: ReactNode }[] }) {
  const [on, setOn] = useState(tabs[0]?.key);
  const cur = tabs.find((t) => t.key === on) ?? tabs[0];
  return (
    <>
      <div className={className}>
        {title}
        <span className="flex items-baseline gap-2">
          <span role="group" aria-label={label} className="flex gap-1 tracking-wider">
            {tabs.map((t) => (
              <button
                key={t.key}
                type="button"
                aria-pressed={t.key === cur?.key}
                title={t.hint}
                onClick={() => setOn(t.key)}
                className={`border px-1.5 py-px text-[12px] whitespace-nowrap uppercase transition-colors ${t.key === cur?.key ? "border-accent bg-accent-soft text-accent" : "border-border text-muted-foreground hover:text-foreground"}`}
              >
                {t.label}
              </button>
            ))}
          </span>
          {cur?.meta ? <span className="text-muted-foreground">{cur.meta}</span> : null}
        </span>
      </div>
      {tabs.map((t) => (
        <div key={t.key} hidden={t.key !== cur?.key}>
          {t.body}
        </div>
      ))}
    </>
  );
}
