import { chainRows, read, rows, solPrice } from "@/lib/data";
import { shortName } from "@/lib/format";
import { logoOf, rowLogo } from "@/lib/logos";
import { shareQuote } from "@/lib/market";
import type { ShareQuote } from "@/lib/quote";
import { type Status, atLeast, statusOf } from "@/lib/status";

export type HolderKind = "etf" | "treasury_company" | "government";
export type ProofTile = {
  id: string;
  label: string;
  name: string;
  kind: HolderKind;
  coins: string[];
  /** USD value found at the holder's attributed addresses */
  usd: number;
  /** SOL at the holder's Solana addresses, for the Solana map */
  sol?: number | null;
  /** on-chain value over the disclosed value, for the coins that have a disclosed figure; null for governments and when none */
  coverage: number | null;
  /** coverage in words */
  status: Status;
  /** the date of the holder's newest disclosed figure when every figure it discloses is more than 92 days old, or the SOL short of it left since */
  old_as_of: string | null;
  href: string;
  logo: string | null;
  /** a fund's last share close and that day's change (the ETF map) */
  quote?: ShareQuote | null;
  /** position and size in percent of the map box */
  x: number;
  y: number;
  w: number;
  h: number;
};
/** One holder across chains, for lists: what its addresses hold, and what it discloses for the coins that have a figure. */
export type HolderSummary = Omit<ProofTile, "x" | "y" | "w" | "h"> & { disclosed_usd: number; found_usd: number };
export type ProofMap = {
  tiles: ProofTile[];
  list: HolderSummary[];
  usd: number;
  holders: number;
  coins: number;
  funds: { checked: number; verified: number };
  /** funds and companies with a disclosed figure: what they disclose, and what we found of it */
  disclosed: { usd: number; found: number; holders: number };
  /** coins found on-chain and the prices that valued them, so the page can re-price the total live */
  amounts: Record<string, number>;
  prices: Record<string, number>; rest: { count: number; usd: number; x: number; y: number; w: number; h: number } | null };

type Rect = { x: number; y: number; w: number; h: number };

/** Squarified treemap (Bruls, Huizing, van Wijk): values sorted large to small, laid out in rows that keep tiles close to square. */
function squarify(values: number[], box: Rect): Rect[] {
  const total = values.reduce((a, b) => a + b, 0);
  const areas = values.map((v) => (v / total) * box.w * box.h);
  const out: Rect[] = [];
  let rect = { ...box };
  const worst = (row: number[], side: number) => {
    const s = row.reduce((a, b) => a + b, 0);
    return Math.max((side * side * Math.max(...row)) / (s * s), (s * s) / (side * side * Math.min(...row)));
  };
  const place = (row: number[]) => {
    const s = row.reduce((a, b) => a + b, 0);
    if (rect.w >= rect.h) {
      const cw = s / rect.h;
      let y = rect.y;
      for (const a of row) out.push({ x: rect.x, y, w: cw, h: a / cw }), (y += a / cw);
      rect = { x: rect.x + cw, y: rect.y, w: rect.w - cw, h: rect.h };
    } else {
      const rh = s / rect.w;
      let x = rect.x;
      for (const a of row) out.push({ x, y: rect.y, w: a / rh, h: rh }), (x += a / rh);
      rect = { x: rect.x, y: rect.y + rh, w: rect.w, h: rect.h - rh };
    }
  };
  let row: number[] = [];
  for (const a of areas) {
    const side = Math.min(rect.w, rect.h);
    if (!row.length || worst([...row, a], side) <= worst(row, side)) row.push(a);
    else place(row), (row = [a]);
  }
  if (row.length) place(row);
  return out;
}

/**
 * Every holder whose addresses we read, on every chain, sized by the USD value found there.
 * Holders under `minShare` of the total are folded into one "smaller holders" tile.
 * With `solanaOnly`, only the SOL funds and companies, valued by the SOL at their Solana addresses.
 */
export function proofMap(aspect = 1.5, minShare = 0.004, solanaOnly = false): ProofMap {
  const prices = read<{ prices: Record<string, { usd: number | null }> }>("coingecko/mnav.json")?.prices ?? {};
  const price = (coin: string) => (coin === "solana" ? (solPrice()?.usd ?? prices.solana?.usd ?? null) : (prices[coin]?.usd ?? null));
  type Acc = { id: string; label: string; name: string; kind: HolderKind; coins: Set<string>; usd: number; found: number; disclosed: number; compared: number; old: number; asOf: string; href: string; logo: string | null; sol?: number };
  const by = new Map<string, Acc>();
  const add = (id: string, init: () => Omit<Acc, "coins" | "usd" | "found" | "disclosed" | "compared" | "old" | "asOf">, coin: string, usd: number, disclosedUsd: number | null, old: boolean, asOf: string | null | undefined) => {
    const a = by.get(id) ?? { ...init(), coins: new Set<string>(), usd: 0, found: 0, disclosed: 0, compared: 0, old: 0, asOf: "" };
    a.coins.add(coin);
    a.usd += usd;
    if (disclosedUsd) (a.found += usd), (a.disclosed += disclosedUsd), a.compared++, old && a.old++, asOf && asOf > a.asOf && (a.asOf = asOf);
    by.set(id, a);
  };

  const amounts: Record<string, number> = {};
  const used: Record<string, number> = {};
  const count = (coin: string, amount: number, p: number) => ((amounts[coin] = (amounts[coin] ?? 0) + amount), (used[coin] = p));
  const sol = price("solana");
  for (const r of rows()) {
    if (!r.registry_id || r.onchain_sol === null || !sol) continue;
    const kind: HolderKind = r.kind === "etf" ? "etf" : "treasury_company";
    count("solana", r.onchain_sol, sol);
    add(r.registry_id, () => ({ id: r.registry_id!, label: r.ticker ?? shortName(r.name, kind), name: r.name, kind, href: `/entity/${r.id}`, logo: rowLogo(r) }), "solana", r.onchain_sol * sol, r.disclosed ? r.disclosed.sol * sol : null, r.old || !!r.left_since, r.disclosed?.as_of);
    const acc = by.get(r.registry_id)!;
    acc.sol = (acc.sol ?? 0) + r.onchain_sol;
  }
  for (const r of solanaOnly ? [] : chainRows().rows) {
    const p = price(r.coin);
    if (!p) continue;
    count(r.coin, r.onchain, p);
    add(r.id, () => ({ id: r.id, label: r.ticker ?? shortName(r.name, r.kind), name: r.name, kind: r.kind, href: `/entity/${r.id}`, logo: logoOf(r) }), r.coin, r.onchain * p, r.kind !== "government" && r.disclosed ? r.disclosed.amount * p : null, r.old, r.disclosed?.as_of);
  }

  const all = [...by.values()].filter((a) => a.usd >= 1).sort((a, b) => b.usd - a.usd);
  const total = all.reduce((s, a) => s + a.usd, 0);
  const funds = all.filter((a) => a.kind === "etf" && a.disclosed > 0);
  const big = all.filter((a) => a.usd >= total * minShare);
  const small = all.slice(big.length);
  const values = [...big.map((a) => a.usd), ...(small.length ? [small.reduce((s, a) => s + a.usd, 0)] : [])];
  const rects = squarify(values, { x: 0, y: 0, w: aspect, h: 1 });
  const pct = (r: Rect) => ({ x: (r.x / aspect) * 100, y: r.y * 100, w: (r.w / aspect) * 100, h: r.h * 100 });
  const list: HolderSummary[] = all.map((a) => ({
    id: a.id,
    label: a.label,
    name: a.name,
    kind: a.kind,
    coins: [...a.coins],
    usd: a.usd,
    sol: a.sol ?? null,
    coverage: a.disclosed ? a.found / a.disclosed : null,
    status: statusOf(a.disclosed ? a.found / a.disclosed : null),
    old_as_of: a.compared && a.old === a.compared ? a.asOf || null : null,
    href: a.href,
    logo: a.logo,
    disclosed_usd: a.disclosed,
    found_usd: a.found,
  }));
  const tiles: ProofTile[] = list.slice(0, big.length).map((a, i) => ({ ...a, ...pct(rects[i]) }));
  const withFigure = all.filter((a) => a.disclosed > 0);
  return {
    tiles,
    list,
    usd: total,
    disclosed: { usd: withFigure.reduce((s, a) => s + a.disclosed, 0), found: withFigure.reduce((s, a) => s + Math.min(a.found, a.disclosed), 0), holders: withFigure.length },
    holders: all.length,
    amounts,
    prices: used,
    coins: new Set(all.flatMap((a) => [...a.coins])).size,
    funds: { checked: funds.length, verified: funds.filter((a) => atLeast(a.found / a.disclosed)).length },
    rest: small.length ? { count: small.length, usd: values.at(-1)!, ...pct(rects.at(-1)!) } : null,
  };
}

/**
 * The SOL ETF map: every SOL fund with an address we traced, sized by the SOL at its addresses. A fund under `floor` of
 * the total is drawn at that size so its ticker, amount and share price stay readable; its tooltip and figures stay exact.
 */
export function etfMap(aspect = 1.5, floor = 0.025): ProofMap & { reported: number; found: number } {
  const sol = solPrice()?.usd ?? null;
  const funds = rows()
    .filter((r) => r.kind === "etf" && r.registry_id && r.onchain_sol !== null && r.disclosed)
    .sort((a, b) => b.onchain_sol! - a.onchain_sol!);
  const total = funds.reduce((s, r) => s + r.onchain_sol!, 0);
  const rects = squarify(
    funds.map((r) => Math.max(r.onchain_sol!, total * floor)),
    { x: 0, y: 0, w: aspect, h: 1 },
  );
  const pct = (r: Rect) => ({ x: (r.x / aspect) * 100, y: r.y * 100, w: (r.w / aspect) * 100, h: r.h * 100 });
  const list: HolderSummary[] = funds.map((r) => ({
    id: r.registry_id!,
    label: r.ticker ?? shortName(r.name, "etf"),
    name: r.name,
    kind: "etf",
    coins: ["solana"],
    usd: sol ? r.onchain_sol! * sol : 0,
    sol: r.onchain_sol,
    coverage: r.coverage,
    status: statusOf(r.coverage),
    old_as_of: r.old || r.left_since ? (r.disclosed?.as_of ?? null) : null,
    href: `/entity/${r.id}`,
    logo: rowLogo(r),
    quote: shareQuote(r.ticker),
    disclosed_usd: sol ? r.disclosed!.sol * sol : 0,
    found_usd: sol ? r.onchain_sol! * sol : 0,
  }));
  const reported = funds.reduce((s, r) => s + r.disclosed!.sol, 0);
  return {
    tiles: list.map((a, i) => ({ ...a, ...pct(rects[i]) })),
    list,
    usd: sol ? total * sol : 0,
    disclosed: { usd: sol ? reported * sol : 0, found: sol ? funds.reduce((s, r) => s + Math.min(r.onchain_sol!, r.disclosed!.sol), 0) * sol : 0, holders: funds.length },
    holders: funds.length,
    amounts: { solana: total },
    prices: sol ? { solana: sol } : {},
    coins: 1,
    funds: { checked: funds.length, verified: funds.filter((r) => atLeast(r.coverage)).length },
    rest: null,
    reported,
    found: total,
  };
}
