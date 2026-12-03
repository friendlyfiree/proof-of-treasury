import { Logo } from "@/components/logo";
import * as f from "@/lib/format";
import type { Receipt, ReceiptSection, Verdict } from "@/lib/receipt";

const STAMP: Record<Verdict, { text: string; cls: string }> = {
  verified: { text: "Verified on-chain", cls: "text-[#0f8a55] border-[#0f8a55]" },
  partial: { text: "Partly verified", cls: "text-[#b46a00] border-[#b46a00]" },
  above: { text: "More than reported", cls: "text-[#1f6fbf] border-[#1f6fbf]" },
  none: { text: "Found on-chain", cls: "text-[#3b4350] border-[#3b4350]" },
  custody: { text: "Held on-chain", cls: "text-[#3b4350] border-[#3b4350]" },
};

const rule = "my-3 border-t border-dashed border-[#17191d]/35";
const amt = (n: number) => f.sol(n, "detailed");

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

function Section({ s, top, multi }: { s: ReceiptSection; top: number; multi: boolean }) {
  return (
    <div>
      <p className="flex items-baseline justify-between text-[10px] font-semibold tracking-[0.18em] uppercase">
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
            <div className="text-[10.5px] text-[#17191d]/60">
              {s.disclosed.label}
              {s.disclosed.as_of ? `, ${f.day(s.disclosed.as_of)}` : ""}
              {s.disclosed.url ? (
                <>
                  {" "}
                  <a href={s.disclosed.url} target="_blank" rel="noopener noreferrer" className="underline decoration-dotted underline-offset-2 hover:text-[#17191d]">
                    source
                  </a>
                </>
              ) : null}
            </div>
          </div>
        ) : (
          <div className="text-[10.5px] text-[#17191d]/60">No reported figure to compare.</div>
        )}
        {s.groups.map((g) => (
          <div key={g.label} className="flex justify-between gap-3">
            <span>
              {g.label}
              {g.count !== null ? <span className="text-[#17191d]/55"> ({g.count.toLocaleString("en-US")})</span> : null}
            </span>
            <span className="tabular-nums">{amt(g.amount)}</span>
          </div>
        ))}
      </div>
      {s.top.length ? (
        <ul className="mt-2 space-y-0.5 text-[11px]">
          {s.top.slice(0, top).map((a) => (
            <li key={a.address} className="flex justify-between gap-3">
              <a href={a.href} target="_blank" rel="noopener noreferrer" className="truncate underline decoration-dotted underline-offset-2 hover:text-[#17191d]" title={a.address}>
                {f.shortAddress(a.address)}
                <span className="ml-1.5 text-[#17191d]/50 no-underline">{a.note}</span>
              </a>
              <span className="shrink-0 tabular-nums text-[#17191d]/80">{amt(a.amount)}</span>
            </li>
          ))}
          {s.more + Math.max(0, s.top.length - top) > 0 ? (
            <li className="text-[#17191d]/55">+ {(s.more + Math.max(0, s.top.length - top)).toLocaleString("en-US")} more on the fund page</li>
          ) : null}
        </ul>
      ) : null}
      <div className="mt-2 flex justify-between gap-3 font-semibold">
        <span>Found on-chain</span>
        <span className="tabular-nums">
          {amt(s.total)} {s.unit}
        </span>
      </div>
      <div className="text-[10.5px] text-[#17191d]/60">Read at {s.read_at}</div>
    </div>
  );
}

/** The receipt itself: off-white paper fed out of a printer slot, line by line, then stamped. Pure CSS, see globals.css. */
export function ReceiptPaper({ r }: { r: Receipt }) {
  const multi = r.sections.length > 1;
  const stamp = STAMP[r.verdict];
  const when = r.issued ? `${f.day(r.issued)}, ${r.issued.slice(11, 16)} UTC` : "";
  return (
    <div data-receipt className="rc-print relative">
      <div className="relative z-10 flex h-5 items-center justify-end rounded-[3px] border border-border-strong bg-[#0c0e11] px-3 shadow-[inset_0_2px_6px_rgba(0,0,0,0.8)]">
        <span className="rc-led size-1.5 rounded-full bg-positive" aria-hidden="true" />
      </div>
      <div className="rc-drop mx-3 -mt-1">
        <div className="rc-paper relative px-5 pt-6 pb-10 font-mono text-[12px] leading-[1.55] sm:px-6">
          <div data-live-stamp className="pointer-events-none absolute top-[74px] right-3 z-10" />
          <div className="text-center">
            <div className="flex items-center justify-center gap-2 text-[11px] font-semibold tracking-[0.22em]">
              <span className="bg-[#17191d] px-1.5 text-[#f1eee6]">POT</span>
              PROOF OF TREASURY
            </div>
            <div className="mt-2 text-[10.5px] tracking-[0.14em] text-[#17191d]/65 uppercase">Proof receipt</div>
            <div className="text-[10.5px] text-[#17191d]/65">
              No. {r.number}
              {when ? ` · ${when}` : ""}
            </div>
          </div>
          <div className={rule} />
          <div className="flex items-center gap-2.5">
            <Logo src={r.logo} name={r.name} size={22} className="ring-[#17191d]/20" />
            <div className="min-w-0">
              <div className="truncate font-sans text-[14px] font-semibold">{r.name}</div>
              <div className="text-[10.5px] tracking-wider text-[#17191d]/60 uppercase">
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
          <div className="my-3 border-t-2 border-double border-[#17191d]/60" />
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
          {r.usd !== null ? <div className="text-[10.5px] text-[#17191d]/60">Prices: Data by CoinGecko API</div> : null}
          <div className="relative flex justify-center py-4">
            <div className={`rc-stamp border-[3px] border-double px-3 py-1.5 text-center uppercase mix-blend-multiply ${stamp.cls}`}>
              <div className="text-[17px] leading-tight font-bold tracking-[0.12em]">{stamp.text}</div>
              <div className="text-[10px] font-semibold tracking-[0.14em]">{[r.coverage !== null ? f.pct(r.coverage) : null, r.sections[0].read_at].filter(Boolean).join(" · ")}</div>
            </div>
          </div>
          {r.verdict === "partial" ? (
            <p className="text-[10.5px] leading-snug text-[#17191d]/65">
              The rest is not yet verified on-chain: usually custody addresses we have not attributed yet, or coins staked where we do not read them. It is not a finding about the holder.
            </p>
          ) : null}
          <div className="mt-3 flex h-9 items-stretch justify-center gap-[1.5px]" aria-hidden="true">
            {bars(r.number).map((w, i) => (
              <span key={i} className={i % 2 ? "bg-transparent" : "bg-[#17191d]"} style={{ width: w * 1.5 }} />
            ))}
          </div>
          <p className="mt-2 text-center text-[10.5px] leading-snug text-[#17191d]/65">
            Every line is a public address. Open any of them and add it up yourself.
          </p>
        </div>
      </div>
    </div>
  );
}
