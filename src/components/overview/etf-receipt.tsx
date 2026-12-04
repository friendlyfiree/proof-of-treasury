import type { CSSProperties, ReactNode } from "react";
import Link from "next/link";
import { PrintOnce } from "@/components/overview/print-once";
import { Stamp } from "@/components/stamp";
import * as f from "@/lib/format";
import { type EtfReceiptData, VERIFIED_AT } from "@/lib/home";

const at = (i: number) => ({ ["--i" as string]: i }) as CSSProperties;

/** label .......... figure */
function Line({ label, value, i, strong = false }: { label: ReactNode; value: ReactNode; i: number; strong?: boolean }) {
  return (
    <p className={`pl flex items-baseline gap-2 ${strong ? "font-semibold" : ""}`} style={at(i)}>
      <span className="min-w-0 truncate">{label}</span>
      <span className="min-w-3 flex-1 translate-y-[-3px] border-b border-dotted border-paper-rule" aria-hidden="true" />
      <span className="shrink-0 tabular-nums">{value}</span>
    </p>
  );
}

/**
 * The home page receipt: one line per SOL fund with what we found against what its issuer reports,
 * then the verified funds and the rest added up apart, the stamp and the Solana slot it was read at.
 * Lines print one after another once per session; every figure is in the HTML from the start.
 */
export function EtfReceipt({ data }: { data: EtfReceiptData }) {
  const { lines, slot } = data;
  const ok = lines.filter((l) => (l.coverage ?? 0) >= VERIFIED_AT);
  const rest = lines.filter((l) => (l.coverage ?? 0) < VERIFIED_AT);
  const sum = (ls: typeof lines, k: "reported" | "onchain") => ls.reduce((a, l) => a + (l[k] ?? 0), 0);
  const n = lines.length;
  return (
    <PrintOnce lines={n + 8}>
      <div className="relative z-10 h-4 rounded-[3px] border border-border-strong bg-card shadow-[inset_0_2px_6px_rgba(0,0,0,0.8)]" aria-hidden="true" />
      <div className="rc-drop mx-3 -mt-1">
        <div className="rc-shade" aria-hidden="true">
          <div className="torn-bottom h-full bg-paper" />
        </div>
        <div className="paper torn-bottom relative bg-paper px-4 pt-5 pb-9 font-mono text-xs leading-[1.7] text-paper-ink sm:px-6">
          <div className="pl text-center" style={at(0)}>
            <p className="font-serif text-lg leading-tight font-semibold">Proof of Treasury</p>
            <p className="text-paper-dim">SOL ETF and ETP receipt</p>
            <p className="text-paper-dim">{f.stamp(data.at)}</p>
          </div>
          <div className="pl rule my-3" style={at(1)} />
          <p className="pl flex justify-between gap-2 text-paper-dim" style={at(1)}>
            <span>Fund</span>
            <span>Found / reported</span>
          </p>
          <ul>
            {lines.map((l, i) => (
              <li key={l.id} className="pl" style={at(i + 2)}>
                <Link href={`/entity/${l.id}`} className="flex items-baseline gap-2 py-[1.5px] decoration-paper-dim underline-offset-2 hover:underline">
                  <span className="w-[4.25rem] shrink-0 font-semibold">{l.ticker}</span>
                  <span className="min-w-0 truncate font-sans">{l.issuer}</span>
                  <span className="min-w-3 flex-1 translate-y-[-3px] border-b border-dotted border-paper-rule" aria-hidden="true" />
                  {l.coverage === null ? (
                    <span className="shrink-0 text-paper-dim">not yet attributed</span>
                  ) : (
                    <span className={`shrink-0 tabular-nums ${l.coverage >= VERIFIED_AT ? "" : "text-ink-partial"}`} data-num={`cov:${l.id}`}>
                      {f.pct(l.coverage)}
                    </span>
                  )}
                </Link>
              </li>
            ))}
          </ul>
          <div className="pl my-3 border-t-[3px] border-double border-paper-ink/50" style={at(n + 2)} />
          <Line i={n + 3} label={`${ok.length} verified ${ok.length === 1 ? "reports" : "report"}`} value={`${f.solInt(sum(ok, "reported"))} SOL`} />
          <Line i={n + 4} label="Found on Solana" value={`${f.solInt(sum(ok, "onchain"))} SOL`} strong />
          {rest.length ? (
            <>
              <Line i={n + 5} label={rest.length === 1 ? "1 other reports" : `${rest.length} others report`} value={`${f.solInt(sum(rest, "reported"))} SOL`} />
              <Line i={n + 6} label="Attributed so far" value={`${f.solInt(sum(rest, "onchain"))} SOL`} />
            </>
          ) : null}
          <div className="flex justify-center pt-6 pb-5">
            <Stamp kind="verified" size="lg" paper className="pl-stamp" detail={`${ok.length} of ${n} funds · slot ${slot ? slot.toLocaleString("en-US") : "--"}`} />
          </div>
          <p className="pl text-center text-paper-dim" style={at(n + 7)}>
            Each line opens the fund&apos;s addresses.
            <br />
            Add them up yourself.
          </p>
        </div>
      </div>
    </PrintOnce>
  );
}
