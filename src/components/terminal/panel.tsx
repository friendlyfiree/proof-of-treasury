import type { ReactNode } from "react";
import { Credit, type CreditKind } from "@/components/cg";
import { type SourceId, dataSource } from "@/lib/sources";

/**
 * A terminal window: short code tag, title, optional source line on the right. Its code is also a command: the panel's id
 * is the code in lower case unless given, and data-code lets the command line find it on the page. A credit sits on the
 * panel's bottom edge, under the data it credits.
 */
export function Panel({
  code,
  title,
  meta,
  id,
  i = 0,
  className = "",
  bodyClassName = "",
  credit,
  source,
  children,
}: {
  code: string;
  title: string;
  meta?: ReactNode;
  id?: string;
  i?: number;
  className?: string;
  bodyClassName?: string;
  credit?: CreditKind | CreditKind[];
  /** the data sources behind the panel, labeled in sources mode */
  source?: SourceId[];
  children: ReactNode;
}) {
  return (
    <section id={id ?? code.toLowerCase()} data-code={code} data-source={source?.length ? dataSource(source) : undefined} aria-label={title} className={`rise flex min-w-0 flex-col border border-border bg-card scroll-mt-32 ${className}`} style={{ ["--i" as string]: i }}>
      {/* a meta that does not fit next to the title moves under it, right-aligned, instead of cutting both */}
      <header className="flex min-h-8 shrink-0 flex-wrap items-center justify-between gap-x-3 border-b border-border bg-panel-head pr-3">
        <div className="flex min-w-0 items-stretch gap-2.5">
          <span className="flex min-h-8 shrink-0 items-center bg-accent px-2 text-[12px] font-semibold tracking-wider text-accent-foreground">{code}</span>
          {/* on phones a long title wraps instead of being cut */}
          <h2 className="min-w-0 self-center py-1.5 text-[12px] leading-snug font-medium uppercase tracking-[0.14em] text-foreground sm:truncate sm:py-0">{title}</h2>
        </div>
        {meta ? <div className="ml-auto max-w-full py-1 pl-3 text-[12px] leading-snug uppercase tracking-wider text-muted-foreground sm:truncate sm:py-0">{meta}</div> : null}
      </header>
      <div className={`min-w-0 flex-1 ${bodyClassName}`}>{children}</div>
      {credit ? (
        <footer className="flex shrink-0 justify-end border-t border-border px-3 py-2">
          <Credit kind={credit} className="justify-end" />
        </footer>
      ) : null}
    </section>
  );
}

/** Label over a big tabular number, used in the monitor header. */
export function Kpi({ label, value, note, tone = "", source }: { label: string; value: ReactNode; note?: ReactNode; tone?: string; source?: SourceId[] }) {
  return (
    <div className="min-w-0 px-4 py-3" data-source={source?.length ? dataSource(source) : undefined} data-source-at="title">
      <p className="text-[12px] uppercase tracking-[0.16em] text-muted-foreground">{label}</p>
      <p className={`mt-1.5 text-2xl font-medium tracking-tight tabular-nums sm:text-[28px] ${tone}`}>{value}</p>
      {note ? <p className="mt-1 text-[12px] leading-snug text-dim">{note}</p> : null}
    </div>
  );
}
