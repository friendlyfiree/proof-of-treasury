import { Logo } from "@/components/logo";
import { Stamp, type StampKind } from "@/components/stamp";
import * as f from "@/lib/format";
import type { Receipt, ReceiptSection, Verdict } from "@/lib/receipt";

const STAMP: Record<Verdict, StampKind> = { verified: "verified", partial: "partial", above: "above", none: "found", custody: "held" };

const amt = (n: number) => f.sol(n, "detailed");
const link = "underline decoration-dotted underline-offset-2 hover:decoration-solid";

/** Bars from the receipt number, so every receipt has its own and the same one every day it is unchanged. */
function bars(seed: string): number[] {
  let h = 2166136261;
  const out: number[] = [];
  for (let i = 0; i < 46; i++) {
    h = Math.imul(h ^ seed.charCodeAt(i % seed.length) ^ i, 16777619) >>> 0;
    out.push(1 + (h % 3));
  }
  return out;
}

/** label .......... figure */
function Line({ label, value, strong = false, num }: { label: React.ReactNode; value: React.ReactNode; strong?: boolean; num?: string }) {
  return (
    <div className={`flex items-baseline gap-2 ${strong ? "font-semibold" : ""}`}>
      <span className="min-w-0 truncate">{label}</span>
      <span className="min-w-3 flex-1 translate-y-[-3px] border-b border-dotted border-paper-rule" aria-hidden="true" />
      <span className="shrink-0 tabular-nums" data-num={num}>
        {value}
      </span>
    </div>
  );
}

function Section({ s, top, multi }: { s: ReceiptSection; top: number; multi: boolean }) {
  const more = s.more + Math.max(0, s.top.length - top);
  return (
    <div>
      <p className="flex items-baseline justify-between font-semibold">
        <span>
          {s.unit} on {s.chain}
        </span>
        {multi && s.coverage !== null ? <span className="tabular-nums">{f.pct(s.coverage)}</span> : null}
      </p>
      <div className="mt-2 space-y-1">
        {s.disclosed ? (
          <div>
            <Line label="Reported" value={amt(s.disclosed.amount)} />
            <div className="text-paper-dim">
              {s.disclosed.label}
              {s.disclosed.as_of ? `, ${f.day(s.disclosed.as_of)}` : ""}
              {s.disclosed.url ? (
                <>
                  {", "}
                  <a href={s.disclosed.url} target="_blank" rel="noopener noreferrer" className={link}>
                    source
                  </a>
                </>
              ) : null}
            </div>
          </div>
        ) : (
          <div className="text-paper-dim">No reported figure to compare.</div>
        )}
        {s.groups.map((g) => (
          <Line
            key={g.label}
            label={
              <>
                {g.label}
                {g.count !== null ? <span className="text-paper-dim"> ({g.count.toLocaleString("en-US")})</span> : null}
              </>
            }
            value={amt(g.amount)}
          />
        ))}
      </div>
      {s.top.length ? (
        <ul className="mt-2 space-y-0.5">
          {s.top.slice(0, top).map((a) => (
            <li key={a.address} className="flex justify-between gap-3">
              <a href={a.href} target="_blank" rel="noopener noreferrer" className={`truncate ${link}`} title={a.address}>
                {f.shortAddress(a.address)}
                <span className="ml-1.5 text-paper-dim">{a.note}</span>
              </a>
              <span className="shrink-0 tabular-nums">{amt(a.amount)}</span>
            </li>
          ))}
          {more > 0 ? <li className="text-paper-dim">+ {more.toLocaleString("en-US")} more on the holder page</li> : null}
        </ul>
      ) : null}
      <div className="mt-2">
        <Line
          strong
          label="Found on-chain"
          value={
            <>
              {amt(s.total)} {s.unit}
            </>
          }
        />
      </div>
      <div className="text-paper-dim">Read at {s.read_at}</div>
    </div>
  );
}

/** The proof receipt: thermal paper fed out of a printer slot line by line, then stamped. CSS only, see globals.css. */
export function ReceiptPaper({ r }: { r: Receipt }) {
  const multi = r.sections.length > 1;
  return (
    <div data-receipt className="rc-print relative">
      <div className="relative z-10 flex h-5 items-center justify-end rounded-[3px] border border-border-strong bg-card px-3 shadow-[inset_0_2px_6px_rgba(0,0,0,0.8)]">
        <span className="rc-led size-1.5 rounded-full bg-positive" aria-hidden="true" />
      </div>
      <div className="rc-drop mx-3 -mt-1">
        <div className="rc-shade" aria-hidden="true">
          <div className="rc-paper torn-bottom h-full bg-paper" />
        </div>
        <div className="rc-paper paper torn-bottom relative bg-paper px-5 pt-6 pb-10 font-mono text-xs leading-[1.6] text-paper-ink sm:px-6">
          <div data-live-stamp className="pointer-events-none absolute top-[74px] right-3 z-10" />
          <div className="text-center">
            <div className="font-serif text-lg font-semibold">Proof of Treasury</div>
            <div className="text-paper-dim">
              Proof receipt No. {r.number}
              {r.issued ? <div>{f.stamp(r.issued)}</div> : null}
            </div>
          </div>
          <div className="rule my-3" />
          <div className="flex items-center gap-2.5">
            <Logo src={r.logo} name={r.name} size={22} className="ring-paper-rule" />
            <div className="min-w-0">
              <div className="truncate font-sans text-sm font-semibold">{r.name}</div>
              <div className="text-paper-dim">{[r.ticker, r.kind === "etf" ? "ETF / ETP" : r.kind === "government" ? "Government" : "Treasury company"].filter(Boolean).join(" · ")}</div>
            </div>
          </div>
          {r.sections.map((s) => (
            <div key={s.coin}>
              <div className="rule my-3" />
              <Section s={s} top={multi ? 3 : 5} multi={multi} />
            </div>
          ))}
          <div className="my-3 border-t-[3px] border-double border-paper-ink/60" />
          {r.usd !== null ? <Line label="Value on-chain" value={f.usd(r.usd, "detailed")} /> : null}
          {r.coverage !== null ? (
            <div className="mt-1 text-base">
              <Line strong label="Coverage" num={`${r.sections.length > 1 ? "all" : "cov"}:${r.id}`} value={f.pct(r.coverage)} />
            </div>
          ) : null}
          {r.usd !== null ? <div className="text-paper-dim">Prices: data provided by CoinGecko</div> : null}
          <div className="relative flex justify-center py-5">
            <Stamp
              kind={STAMP[r.verdict]}
              size="lg"
              paper
              className="rc-stamp"
              detail={[r.coverage !== null ? f.pct(r.coverage) : null, r.sections[0].read_at].filter(Boolean).join(" · ")}
            />
          </div>
          {r.verdict === "partial" ? <p className="text-paper-dim">Not a finding about the holder: the rest is not yet attributed.</p> : null}
          <div className="mt-3 flex h-9 items-stretch justify-center gap-[1.5px]" aria-hidden="true">
            {bars(r.number).map((w, i) => (
              <span key={i} className={i % 2 ? "bg-transparent" : "bg-paper-ink"} style={{ width: w * 1.5 }} />
            ))}
          </div>
          <p className="mt-2 text-center text-paper-dim">Every line is a public address. Open any of them and add it up.</p>
        </div>
      </div>
    </div>
  );
}
