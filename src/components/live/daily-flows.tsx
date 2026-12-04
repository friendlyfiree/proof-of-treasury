import * as f from "@/lib/format";
import type { DayFlow } from "@/lib/home";

const H = 168;

/**
 * Net SOL into (up) and out of (down) fund wallets per UTC day. Pointing at a day, or focusing it, shows each fund's part.
 * Plain HTML and CSS: no chart library, nothing to load.
 */
export function DailyFlows({ days }: { days: DayFlow[] }) {
  const up = Math.max(1, ...days.map((d) => d.net));
  const down = Math.max(1, ...days.map((d) => -d.net));
  const span = up + down;
  const zero = (up / span) * H;
  const total = days.reduce((a, d) => a + d.net, 0);
  const big = [...days].sort((a, b) => Math.abs(b.net) - Math.abs(a.net))[0];
  const lead = big?.funds[0];

  return (
    <figure className="min-w-0">
      <figcaption className="max-w-3xl font-serif text-lg leading-snug text-balance">
        Over {days.length} days, {f.solInt(Math.abs(total))} SOL net {total < 0 ? "left" : "went into"} the wallets we attribute to funds.
        {big && big.net !== 0 ? (
          <span className="text-muted-foreground">
            {" "}
            The largest day was {f.dayShort(big.day)}: {f.signed(big.net, f.solInt)} SOL{lead && Math.abs(lead.net) >= Math.abs(big.net) * 0.6 ? `, mostly ${lead.ticker}` : ""}.
          </span>
        ) : null}
      </figcaption>

      <div className="mt-5 flex gap-3">
        <div className="relative w-14 shrink-0 text-right text-xs text-dim tabular-nums" style={{ height: H }} aria-hidden="true">
          <span className="absolute right-0 top-0 -translate-y-1/2">{f.signed(up, f.sol)}</span>
          {zero > 16 && zero < H - 16 ? (
            <span className="absolute right-0 -translate-y-1/2" style={{ top: zero }}>
              0
            </span>
          ) : null}
          <span className="absolute right-0 bottom-0 translate-y-1/2">{f.signed(-down, f.sol)}</span>
        </div>
        <ol className="relative flex min-w-0 flex-1 gap-px" style={{ height: H }} aria-label="Net SOL per day">
          <span className="pointer-events-none absolute inset-x-0 border-t border-border-strong" style={{ top: zero }} aria-hidden="true" />
          {days.map((d, i) => {
            const h = Math.max(d.net === 0 ? 0 : 2, (Math.abs(d.net) / span) * H);
            const right = i > days.length / 2;
            return (
              <li
                key={d.day}
                tabIndex={0}
                aria-label={`${f.day(d.day)}: net ${f.signed(d.net, f.solInt)} SOL`}
                className="group relative flex-1 cursor-default outline-none hover:bg-muted/60 focus-visible:bg-muted/60"
              >
                <span
                  className={`absolute inset-x-[15%] ${d.net >= 0 ? "bg-positive" : "bg-negative"}`}
                  style={d.net >= 0 ? { top: zero - h, height: h } : { top: zero, height: h }}
                />
                <div
                  className={`pointer-events-none absolute top-0 z-20 hidden w-56 border border-border-strong bg-card p-2.5 text-xs shadow-lg group-hover:block group-focus-visible:block ${right ? "right-full mr-1" : "left-full ml-1"}`}
                >
                  <p className="text-muted-foreground">{f.day(d.day)}</p>
                  <p className="mt-0.5 flex justify-between gap-3">
                    <span>Net</span>
                    <span className={`tabular-nums ${d.net < 0 ? "text-negative" : d.net > 0 ? "text-positive" : ""}`}>{f.signed(d.net, f.solInt)} SOL</span>
                  </p>
                  {d.funds.length ? (
                    <ul className="mt-1.5 space-y-0.5 border-t border-border pt-1.5">
                      {d.funds.slice(0, 7).map((x) => (
                        <li key={x.ticker} className="flex justify-between gap-3">
                          <span>{x.ticker}</span>
                          <span className="tabular-nums text-muted-foreground">{f.signed(x.net, f.solInt)}</span>
                        </li>
                      ))}
                      {d.funds.length > 7 ? <li className="text-dim">{d.funds.length - 7} more funds</li> : null}
                    </ul>
                  ) : (
                    <p className="mt-1 text-dim">No moves in or out.</p>
                  )}
                </div>
              </li>
            );
          })}
        </ol>
      </div>
      <div className="mt-2 flex justify-between pl-[4.25rem] text-xs text-dim tabular-nums" aria-hidden="true">
        <span>{f.dayShort(days[0]?.day)}</span>
        <span>{f.dayShort(days[Math.floor(days.length / 2)]?.day)}</span>
        <span>{f.dayShort(days.at(-1)?.day)}</span>
      </div>
    </figure>
  );
}
