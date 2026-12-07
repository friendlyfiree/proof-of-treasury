"use client";

/** A page that failed while it was shown: say so plainly and offer to load it again. */
export default function PageError({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <section aria-label="This page did not load" className="border border-border bg-card">
      <header className="flex min-h-8 items-center gap-2.5 border-b border-border bg-panel-head">
        <span className="flex h-8 items-center bg-accent px-2 text-[12px] font-semibold tracking-wider text-accent-foreground">ERR</span>
        <h2 className="text-[12px] font-medium uppercase tracking-[0.14em]">This page did not load</h2>
      </header>
      <div className="space-y-3 px-4 py-4">
        <p className="font-sans text-[13px] text-muted-foreground">Something went wrong while showing this page. Loading it again usually works.</p>
        <button type="button" onClick={reset} className="h-7 bg-accent px-2.5 text-[12px] font-semibold tracking-wider text-accent-foreground hover:brightness-110">
          LOAD AGAIN
        </button>
      </div>
    </section>
  );
}
