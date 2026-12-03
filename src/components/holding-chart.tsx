import * as f from "@/lib/format";

/** Step chart of SOL holdings over time. Server-rendered SVG, no client JS. */
export function HoldingChart({ points, label }: { points: [number, number][]; label: string }) {
  if (points.length < 2) return null;
  const W = 640;
  const H = 200;
  const pad = { l: 8, r: 8, t: 12, b: 24 };
  const xs = points.map((p) => p[0]);
  const x0 = Math.min(...xs);
  const x1 = Math.max(...xs, Date.now());
  const yMax = Math.max(...points.map((p) => p[1])) * 1.08;
  const x = (t: number) => pad.l + ((t - x0) / (x1 - x0 || 1)) * (W - pad.l - pad.r);
  const y = (v: number) => H - pad.b - (v / (yMax || 1)) * (H - pad.t - pad.b);

  let d = `M ${x(points[0][0])} ${y(points[0][1])}`;
  for (let i = 1; i < points.length; i++) d += ` H ${x(points[i][0])} V ${y(points[i][1])}`;
  d += ` H ${x(x1)}`;
  const area = `${d} V ${H - pad.b} H ${x(points[0][0])} Z`;
  const last = points.at(-1)!;
  const iso = (t: number) => new Date(t).toISOString().slice(0, 10);

  return (
    <figure className="rounded-lg border border-border bg-card p-4">
      <svg viewBox={`0 0 ${W} ${H}`} className="h-auto w-full" role="img" aria-label={`${label}: from ${f.sol(points[0][1])} SOL on ${f.day(iso(points[0][0]))} to ${f.sol(last[1])} SOL on ${f.day(iso(last[0]))}`}>
        <path d={area} className="fill-muted" />
        <path d={d} fill="none" className="stroke-foreground" strokeWidth={1.5} />
        <line x1={pad.l} x2={W - pad.r} y1={H - pad.b} y2={H - pad.b} className="stroke-border" />
        <text x={pad.l} y={H - 6} className="fill-muted-foreground text-[11px]">
          {f.day(iso(x0))}
        </text>
        <text x={W - pad.r} y={H - 6} textAnchor="end" className="fill-muted-foreground text-[11px]">
          {f.day(iso(x1))}
        </text>
        <text x={x(last[0])} y={y(last[1]) - 6} textAnchor="end" className="fill-foreground font-mono text-[11px]">
          {f.sol(last[1])} SOL
        </text>
      </svg>
      <figcaption className="mt-2 text-xs text-muted-foreground">{label}</figcaption>
    </figure>
  );
}
