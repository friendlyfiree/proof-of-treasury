import { Credit } from "@/components/cg";
import { Logo } from "@/components/logo";
import * as f from "@/lib/format";
import type { Receipt, ReceiptSection, Verdict } from "@/lib/receipt";
import { OLD_NOTE, STATUS, leftSinceNote, matchedOn } from "@/lib/status";

const STAMP: Record<Verdict, { text: string; cls: string }> = {
  matches: { text: "Matches disclosure", cls: "text-positive border-positive/40 bg-verified-bg" },
  partial: { text: "Partly found", cls: "text-partial border-partial/40" },
  above: { text: "Above disclosure", cls: "text-link border-link/40" },
  not_found: { text: "Not yet found", cls: "text-muted-foreground border-border-strong" },
  not_attributed: { text: "Not attributed yet", cls: "text-muted-foreground border-border-strong" },
  zero: { text: "Reports 0", cls: "text-muted-foreground border-border-strong" },
  no_figure: { text: "Found on-chain", cls: "text-muted-foreground border-border-strong" },
  custody: { text: "Held on-chain", cls: "text-muted-foreground border-border-strong" },
};

const rule = "my-3 border-t border-dashed border-border";
const amt = (n: number) => f.sol(n, "exact");

function Section({ s, top, multi }: { s: ReceiptSection; top: number; multi: boolean }) {
  return (
    <div>
      <p className="flex items-baseline justify-between text-[12px] font-semibold tracking-[0.18em] uppercase">
        <span>
          {s.unit} on {s.chain}
        </span>
        {multi && s.coverage !== null ? <span className="tabular-nums">{f.pct(s.coverage)}</span> : null}
      </p>
      <div className="mt-2 space-y-1">
        {s.disclosed ? (
          <div>
            <div className="flex justify-between gap-3">
              <span>Reported</span>
              <span className="tabular-nums">{amt(s.disclosed.amount)}</span>
            </div>
            <div className="text-[12px] text-muted-foreground">
              {s.disclosed.label}
              {s.disclosed.as_of ? `, ${f.day(s.disclosed.as_of)}` : ""}
              {s.disclosed.url ? (
                <>
                  {" "}
                  <a href={s.disclosed.url} target="_blank" rel="noopener noreferrer" className="underline decoration-dotted underline-offset-2 hover:text-foreground">
                    source
                  </a>
                </>
              ) : null}
            </div>
          </div>
        ) : (
          <div className="text-[12px] text-muted-foreground">No reported figure to compare.</div>
        )}
        {s.groups.map((g) => (
          <div key={g.label} className="flex justify-between gap-3">
            <span>
              {g.label}
              {g.count !== null ? <span className="text-muted-foreground"> ({g.count.toLocaleString("en-US")})</span> : null}
            </span>
            <span className="tabular-nums">{amt(g.amount)}</span>
          </div>
        ))}
      </div>
      {s.top.length ? (
        <ul className="mt-2 space-y-0.5 text-[12px]">
          {s.top.slice(0, top).map((a) => (
            <li key={a.address} className="flex justify-between gap-3">
              <a href={a.href} target="_blank" rel="noopener noreferrer" className="truncate underline decoration-dotted underline-offset-2 hover:text-foreground" title={a.address}>
                {f.shortAddress(a.address)}
                <span className="ml-1.5 text-muted-foreground no-underline">{a.note}</span>
              </a>
              <span className="shrink-0 tabular-nums text-muted-foreground">{amt(a.amount)}</span>
            </li>
          ))}
          {s.more + Math.max(0, s.top.length - top) > 0 ? (
            <li className="text-muted-foreground">+ {(s.more + Math.max(0, s.top.length - top)).toLocaleString("en-US")} more on the fund page</li>
          ) : null}
        </ul>
      ) : null}
      <div className="mt-2 flex justify-between gap-3 font-semibold">
        <span>Found on-chain</span>
        <span className="tabular-nums">
          {amt(s.total)} {s.unit}
        </span>
      </div>
      <div className="text-[12px] text-muted-foreground">Read at {s.read_at}</div>
    </div>
  );
}

/** The proof: what the holder reports, what we read at its addresses, and the verdict, in a terminal panel. */
export function ReceiptPaper({ r }: { r: Receipt }) {
  const multi = r.sections.length > 1;
  const stamp = r.left_since ? { ...STAMP.matches, text: matchedOn(r.left_since) } : STAMP[r.verdict];
  // a reported zero names its coin: "Reports 0 SOL"
  const zero = r.sections.find((x) => x.disclosed?.amount === 0)?.unit ?? null;
  const when = r.issued ? `${f.day(r.issued)}, ${r.issued.slice(11, 16)} UTC` : "";
  return (
    <div data-receipt className="relative">
      <div>
        <div className="relative border border-border bg-card px-5 pt-6 pb-6 font-mono text-[12px] leading-[1.55] sm:px-6">
          <div className="text-center">
            <div className="flex items-center justify-center gap-2 text-[12px] font-semibold tracking-[0.22em]">
              <span className="bg-accent px-1.5 text-accent-foreground">POT</span>
              PROOF OF TREASURY
            </div>
            <div className="mt-2 text-[12px] tracking-[0.14em] text-muted-foreground uppercase">Holdings proof</div>
            <div className="text-[12px] text-muted-foreground">
              No. {r.number}
              {when ? ` · ${when}` : ""}
            </div>
            {/* VERIFY LIVE adds its result here once the browser has re-read the chain */}
            <div data-live-stamp className="mt-3 flex justify-center empty:hidden" />
          </div>
          <div className={rule} />
          <div className="flex items-center gap-2.5">
            <Logo src={r.logo} name={r.name} size={22} className="ring-border" />
            <div className="min-w-0">
              <div className="truncate font-sans text-[14px] font-semibold">{r.name}</div>
              <div className="text-[12px] tracking-wider text-muted-foreground uppercase">
                {[r.ticker, r.kind === "etf" ? "ETF / ETP" : r.kind === "government" ? "Government" : "Treasury company"].filter(Boolean).join(" · ")}
              </div>
            </div>
          </div>
          {r.sections.map((s) => (
            <div key={s.coin}>
              <div className={rule} />
              <Section s={s} top={multi ? 3 : 5} multi={multi} />
            </div>
          ))}
          <div className="my-3 border-t-2 border-double border-border-strong" />
          {r.usd !== null ? (
            <div className="flex justify-between gap-3">
              <span>Value on-chain</span>
              <span className="tabular-nums">{f.usd(r.usd, "detailed")}</span>
            </div>
          ) : null}
          {r.coverage !== null ? (
            <div className="flex justify-between gap-3 text-[15px] font-semibold">
              <span>Coverage</span>
              <span className="tabular-nums">{f.pct(r.coverage)}</span>
            </div>
          ) : null}
          {r.usd !== null ? <Credit kind="cg" /> : null}
          <div className="relative flex justify-center py-4">
            <div className={`border px-3 py-1.5 text-center uppercase ${stamp.cls}`}>
              <div className="text-[17px] leading-tight font-bold tracking-[0.12em]">{r.verdict === "zero" && zero ? `${stamp.text} ${zero}` : stamp.text}</div>
              <div className="text-[12px] font-semibold tracking-[0.14em]">{[r.coverage !== null ? f.pct(r.coverage) : null, r.sections[0].read_at].filter(Boolean).join(" · ")}</div>
            </div>
          </div>
          {r.old_as_of ? <p className="mb-1 text-center text-[12px] leading-snug text-accent">Against the figure of {f.day(r.old_as_of)}: {OLD_NOTE.charAt(0).toLowerCase() + OLD_NOTE.slice(1)}</p> : null}
          {r.verdict !== "custody" && r.verdict !== "no_figure" && r.verdict !== "matches" ? <p className="text-[12px] leading-snug text-muted-foreground">{r.left_since ? leftSinceNote(r.left_since) : STATUS[r.verdict].note}</p> : null}
          <p className="mt-2 text-center text-[12px] leading-snug text-muted-foreground">
            Every line is a public address. Open any of them and add it up yourself.
          </p>
        </div>
      </div>
    </div>
  );
}
