import * as f from "@/lib/format";

type Series = [number, number][];

/**
 * Step chart of disclosed SOL holdings over time, with the daily on-chain
 * total drawn on top as dots and a line. Server-rendered SVG, no client JS.
 */
export function HoldingChart({ points, onchain = [], label }: { points: Series; onchain?: Series; label: string }) {
  const all = [...points, ...onchain];
  if (new Set(all.map((p) => p[0])).size < 2) return null;
  const W = 640;
  const H = 200;
  const pad = { l: 8, r: 8, t: 12, b: 24 };
  const xs = all.map((p) => p[0]);
  const x0 = Math.min(...xs);
  const x1 = Math.max(...xs, Date.now());
  // three grid lines at a clean step, the top one just above the highest value
  const raw = Math.max(...all.map((p) => p[1])) * 1.05 || 1;
  const mag = 10 ** Math.floor(Math.log10(raw / 3));
  const step = [1, 1.2, 1.5, 2, 2.5, 3, 4, 5, 6, 8, 10].map((m) => m * mag).find((v) => v * 3 >= raw)!;
  const yMax = step * 3;
  const x = (t: number) => pad.l + ((t - x0) / (x1 - x0 || 1)) * (W - pad.l - pad.r);
  const y = (v: number) => H - pad.b - (v / (yMax || 1)) * (H - pad.t - pad.b);
  const iso = (t: number) => new Date(t).toISOString().slice(0, 10);
  // labels are HTML over the SVG, placed in percent, so they stay 12 px however wide the chart is drawn
  const px = (v: number) => `${(v / W) * 100}%`;
  const py = (v: number) => `${(v / H) * 100}%`;
  const tag = "pointer-events-none absolute font-mono text-[12px] leading-none";

  let d = "";
  let area = "";
  // one disclosed figure is a level to compare against, not a history: drawn as a dashed line across
  const level = points.length === 1 ? points[0][1] : null;
  if (points.length > 1) {
    d = `M ${x(points[0][0])} ${y(points[0][1])}`;
    for (let i = 1; i < points.length; i++) d += ` H ${x(points[i][0])} V ${y(points[i][1])}`;
    d += ` H ${x(x1)}`;
    area = `${d} V ${H - pad.b} H ${x(points[0][0])} Z`;
  }
  // a daily on-chain record much younger than the disclosed history would be a few pixels wide: its newest reading is
  // drawn as one labeled point instead, and the caption says where the record starts
  const narrow = onchain.length > 1 && x(onchain.at(-1)![0]) - x(onchain[0][0]) < 24;
  const drawn = narrow ? onchain.slice(-1) : onchain;
  const line = drawn.map((p, i) => `${i ? "L" : "M"} ${x(p[0])} ${y(p[1])}`).join(" ");
  const below = drawn.length > 1 ? `${line} V ${H - pad.b} H ${x(drawn[0][0])} Z` : "";
  const last = points.at(-1);
  const lastChain = onchain.at(-1);
  const summary = [
    last ? `disclosed ${f.sol(last[1])} SOL on ${f.day(iso(last[0]))}` : null,
    lastChain ? `on-chain ${f.sol(lastChain[1])} SOL on ${f.day(iso(lastChain[0]))}` : null,
  ]
    .filter(Boolean)
    .join(", ");

  return (
    <figure className="p-3">
      <div className="relative">
      <svg viewBox={`0 0 ${W} ${H}`} className="h-auto w-full" role="img" aria-label={`${label}: ${summary}`}>
        <defs>
          <linearGradient id="hc-onchain" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" className="[stop-color:var(--link)]" stopOpacity={0.22} />
            <stop offset="1" className="[stop-color:var(--link)]" stopOpacity={0} />
          </linearGradient>
        </defs>
        {[0, 1, 2, 3].map((k) => (
          <g key={k}>
            <line x1={pad.l} x2={W - pad.r} y1={y(step * k)} y2={y(step * k)} className="stroke-border" strokeDasharray={k ? "2 4" : undefined} />
          </g>
        ))}
        {area && <path d={area} className="fill-muted/60" />}
        {below && <path d={below} fill="url(#hc-onchain)" />}
        {level !== null && (
          <g>
            <line x1={pad.l} x2={W - pad.r} y1={y(level)} y2={y(level)} className="stroke-foreground" strokeWidth={1} strokeDasharray="5 4" />
          </g>
        )}
        {d && <path d={d} fill="none" className="stroke-foreground" strokeWidth={1.5} />}
        {drawn.length > 1 && <path d={line} fill="none" className="stroke-link" strokeWidth={1.5} />}
        {drawn.length <= 12 &&
          drawn.map((p) => <circle key={p[0]} cx={x(p[0])} cy={y(p[1])} r={3} className="fill-link" />)}
      </svg>
      <div aria-hidden="true">
        {[1, 2, 3].map((k) => (
          <span key={k} className={`${tag} -translate-y-[calc(100%+3px)] text-muted-foreground`} style={{ left: px(pad.l), top: py(y(step * k)) }}>
            {f.sol(step * k)}
          </span>
        ))}
        {level !== null ? (
          <span className={`${tag} -translate-y-[calc(100%+3px)] text-foreground`} style={{ right: px(pad.r), top: py(y(level)) }}>
            {`DISCLOSED ${f.sol(level)}`}
          </span>
        ) : null}
        {narrow && lastChain ? (
          <span className={`${tag} -translate-y-1/2 bg-card px-1 text-link`} style={{ right: px(W - x(lastChain[0]) + 6), top: py(y(lastChain[1])) }}>
            {`ON-CHAIN ${f.sol(lastChain[1])}`}
          </span>
        ) : null}
        <span className={`${tag} bottom-0 text-muted-foreground`} style={{ left: px(pad.l) }}>
          {f.day(iso(x0))}
        </span>
        <span className={`${tag} bottom-0 text-muted-foreground`} style={{ right: px(pad.r) }}>
          {f.day(iso(x1))}
        </span>
      </div>
      </div>
      <figcaption className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted-foreground">
        {points.length > 0 && (
          <span className="flex items-center gap-1.5">
            <span aria-hidden className={`inline-block w-4 ${level !== null ? "border-t border-dashed border-foreground" : "h-0.5 bg-foreground"}`} />
            Disclosed{last ? <>, <span className="font-mono tabular-nums">{f.sol(last[1])}</span> SOL</> : null}
          </span>
        )}
        {onchain.length > 0 && (
          <span className="flex items-center gap-1.5">
            <span aria-hidden className="inline-block size-2 rounded-full bg-link" />
            On-chain{lastChain ? <>, <span className="font-mono tabular-nums">{f.sol(lastChain[1])}</span> SOL</> : null}
            {/* the daily on-chain record is young: say where it starts rather than let a short line look like a gap */}
            <span className="text-dim">, history from {f.day(new Date(onchain[0][0]).toISOString())}</span>
          </span>
        )}
        <span>{label}</span>
      </figcaption>
    </figure>
  );
}
