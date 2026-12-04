import type { ReactNode } from "react";

/**
 * A section of a page: a plain heading over a dashed till-roll rule, an optional source line on the right.
 * No box, no tag: hierarchy comes from the page, not from chrome around every block.
 */
export function Panel({
  title,
  meta,
  id,
  className = "",
  bodyClassName = "",
  children,
}: {
  /** kept for call sites that still pass it; not shown */
  code?: string;
  title: string;
  meta?: ReactNode;
  id?: string;
  i?: number;
  className?: string;
  bodyClassName?: string;
  children: ReactNode;
}) {
  return (
    <section id={id} aria-label={title} className={`flex min-w-0 scroll-mt-20 flex-col ${className}`}>
      <header className="flex items-baseline justify-between gap-4 pb-2">
        <h2 className="text-base font-semibold text-balance text-foreground">{title}</h2>
        {meta ? <div className="hidden shrink-0 text-xs text-muted-foreground sm:block">{meta}</div> : null}
      </header>
      <div className={`rule min-w-0 flex-1 ${bodyClassName}`}>{children}</div>
    </section>
  );
}

/** A receipt line: label, dotted leader, figure. note sits under it in small type. */
/** num: a key for npm run check:site, which checks that the same figure reads the same on every page. */
export function Kpi({ label, value, note, tone = "", num }: { label: ReactNode; value: ReactNode; note?: ReactNode; tone?: string; num?: string }) {
  return (
    <div className="min-w-0 py-2">
      <p className="flex items-baseline gap-2">
        <span className="shrink-0 text-muted-foreground">{label}</span>
        <span className="min-w-4 flex-1 translate-y-[-3px] border-b border-dotted border-border-strong" aria-hidden="true" />
        <span className={`shrink-0 text-lg tabular-nums ${tone}`} data-num={num}>
          {value}
        </span>
      </p>
      {note ? <p className="mt-0.5 text-xs text-dim">{note}</p> : null}
    </div>
  );
}
