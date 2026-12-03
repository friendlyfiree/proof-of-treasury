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
  const yMax = Math.max(...all.map((p) => p[1])) * 1.08;
  const x = (t: number) => pad.l + ((t - x0) / (x1 - x0 || 1)) * (W - pad.l - pad.r);
  const y = (v: number) => H - pad.b - (v / (yMax || 1)) * (H - pad.t - pad.b);
  const iso = (t: number) => new Date(t).toISOString().slice(0, 10);

  let d = "";
  let area = "";
  if (points.length) {
    d = `M ${x(points[0][0])} ${y(points[0][1])}`;
    for (let i = 1; i < points.length; i++) d += ` H ${x(points[i][0])} V ${y(points[i][1])}`;
    d += ` H ${x(x1)}`;
    area = `${d} V ${H - pad.b} H ${x(points[0][0])} Z`;
  }
  const line = onchain.map((p, i) => `${i ? "L" : "M"} ${x(p[0])} ${y(p[1])}`).join(" ");
  const last = points.at(-1);
  const lastChain = onchain.at(-1);
  const summary = [
    last ? `disclosed ${f.sol(last[1])} SOL on ${f.day(iso(last[0]))}` : null,
    lastChain ? `on-chain ${f.sol(lastChain[1])} SOL on ${f.day(iso(lastChain[0]))}` : null,
  ]
    .filter(Boolean)
    .join(", ");

  return (
    <figure className="rounded-lg border border-border bg-card p-4">
      <svg viewBox={`0 0 ${W} ${H}`} className="h-auto w-full" role="img" aria-label={`${label}: ${summary}`}>
        {area && <path d={area} className="fill-muted" />}
        {d && <path d={d} fill="none" className="stroke-foreground" strokeWidth={1.5} />}
        {onchain.length > 1 && <path d={line} fill="none" className="stroke-link" strokeWidth={1.5} />}
        {onchain.map((p) => (
          <circle key={p[0]} cx={x(p[0])} cy={y(p[1])} r={3} className="fill-link" />
        ))}
        <line x1={pad.l} x2={W - pad.r} y1={H - pad.b} y2={H - pad.b} className="stroke-border" />
        <text x={pad.l} y={H - 6} className="fill-muted-foreground text-[11px]">
          {f.day(iso(x0))}
        </text>
        <text x={W - pad.r} y={H - 6} textAnchor="end" className="fill-muted-foreground text-[11px]">
          {f.day(iso(x1))}
        </text>
      </svg>
      <figcaption className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted-foreground">
        {points.length > 0 && (
          <span className="flex items-center gap-1.5">
            <span aria-hidden className="inline-block h-0.5 w-4 bg-foreground" />
            Disclosed{last ? <>, <span className="font-mono tabular-nums">{f.sol(last[1])}</span> SOL</> : null}
          </span>
        )}
        {onchain.length > 0 && (
          <span className="flex items-center gap-1.5">
            <span aria-hidden className="inline-block size-2 rounded-full bg-link" />
            On-chain{lastChain ? <>, <span className="font-mono tabular-nums">{f.sol(lastChain[1])}</span> SOL</> : null}
          </span>
        )}
        <span>{label}</span>
      </figcaption>
    </figure>
  );
}
