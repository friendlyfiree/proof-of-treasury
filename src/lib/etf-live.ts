"use client";

import { rpc, sleep, SLOTS_PER_EPOCH, STAKE_PROGRAM, U64_MAX, u64s } from "@/lib/sol-live";

// The SOL ETF monitor's live read: the visitor's browser re-reads every account of the SOL ETFs through /api/rpc,
// 100 a call, and classifies each stake account by its delegation against the current epoch.

export type MonFund = { id: string; ticker: string; name: string; logo: string | null; total: number; read_at: string; addresses: string[] };
/** A fund as the page renders it before the list arrives. */
export type MonRow = Omit<MonFund, "addresses"> & { n: number };
export type MonList = { epochs: Record<string, number>; earned: { epoch: number; sol: number; usd: number | null } | null; funds: MonFund[] };

/** What one account is right now, one byte per account. */
export const CELL = { pending: 0, wallet: 1, active: 2, activating: 3, deactivating: 4, idle: 5, closed: 6 } as const;

export type FundRead = { read: number; sol: number; activating: number; deactivating: number; idle: number; wallet: number; cells: Uint8Array };
export type MonState = {
  /** off: not started; busy: the RPC refused, the daily read stands */
  phase: "off" | "loading" | "reading" | "done" | "busy";
  list: MonList | null;
  funds: FundRead[];
  read: number;
  of: number;
  sum: number;
  slot: number | null;
  ms: number | null;
  at: number | null;
};

type Acc = { lamports: number; owner: string; data: [string, string] } | null;
type Ctx<T> = { context: { slot: number }; value: T[] };

const OFF: MonState = { phase: "off", list: null, funds: [], read: 0, of: 0, sum: 0, slot: null, ms: null, at: null };
let state = OFF;
const subs = new Set<() => void>();
const set = (p: Partial<MonState>) => {
  state = { ...state, ...p };
  subs.forEach((f) => f());
};
export const subscribe = (f: () => void) => {
  subs.add(f);
  return () => void subs.delete(f);
};
export const snapshot = () => state;
export const serverSnapshot = () => OFF;

export const BATCH = 100;
const WORKERS = 3;
export const MIN_GAP_MS = 30_000;
export const EVERY_MS = 5 * 60_000;
let running = false;
let last = 0;
/** When the last read began, 0 before the first: the next may start MIN_GAP_MS after it. */
export const lastRead = () => last;

// delegated stake, activation epoch, deactivation epoch: bytes 156 to 180 of a stake account
const SLICE = { offset: 156, length: 24 };

function classify(v: NonNullable<Acc>, epoch: bigint): { cell: number; stake: number } {
  if (v.owner !== STAKE_PROGRAM) return { cell: CELL.wallet, stake: 0 };
  const [stake, act, deact] = u64s(v.data[0], 3);
  const sol = Number(stake) / 1e9;
  if (stake === BigInt(0)) return { cell: CELL.idle, stake: 0 };
  if (deact === U64_MAX) return { cell: act >= epoch ? CELL.activating : CELL.active, stake: sol };
  if (deact === epoch && act < epoch) return { cell: CELL.deactivating, stake: sol };
  return { cell: deact < epoch || act === deact ? CELL.idle : CELL.active, stake: sol };
}

async function batch(addrs: string[]): Promise<Ctx<Acc>> {
  for (let attempt = 0; ; attempt++) {
    try {
      return await rpc<Ctx<Acc>>("getMultipleAccounts", [addrs, { encoding: "base64", dataSlice: SLICE, commitment: "confirmed" }]);
    } catch (err) {
      if (attempt >= 1) throw err;
      await sleep(1500); // 429 or a slow node: wait and try that batch once more
    }
  }
}

/** Starts a read unless one is running or the last began under 30 s ago. */
export async function readAll(): Promise<boolean> {
  if (running || Date.now() - last < MIN_GAP_MS) return false;
  running = true;
  last = Date.now();
  try {
    if (!state.list) {
      set({ phase: "loading" });
      const r = await fetch("/etf-accounts.json");
      if (!r.ok) throw new Error(`list ${r.status}`);
      set({ list: (await r.json()) as MonList });
    }
    const list = state.list!;
    const flat = list.funds.flatMap((f, fi) => f.addresses.map((a, ai) => [a, fi, ai] as const));
    if (!flat.length) throw new Error("no accounts");
    const funds: FundRead[] = list.funds.map((f) => ({ read: 0, sol: 0, activating: 0, deactivating: 0, idle: 0, wallet: 0, cells: new Uint8Array(f.addresses.length) }));
    set({ phase: "reading", funds, read: 0, of: flat.length, sum: 0, slot: null, ms: null });
    const chunks: (typeof flat)[] = [];
    for (let i = 0; i < flat.length; i += BATCH) chunks.push(flat.slice(i, i + BATCH));
    const t0 = performance.now();
    let next = 0;
    let read = 0;
    let sum = 0;
    let slot = 0;
    let epoch: bigint | null = null;
    const worker = async (w: number) => {
      await sleep(w * 120); // spread the calls instead of a burst
      while (next < chunks.length) {
        const chunk = chunks[next++];
        const r = await batch(chunk.map((c) => c[0]));
        slot = Math.max(slot, r.context.slot);
        epoch ??= BigInt(Math.floor(r.context.slot / SLOTS_PER_EPOCH));
        r.value.forEach((v, i) => {
          const [, fi, ai] = chunk[i];
          const f = funds[fi];
          f.read++;
          read++;
          if (!v) return void (f.cells[ai] = CELL.closed);
          const sol = v.lamports / 1e9;
          const c = classify(v, epoch!);
          f.cells[ai] = c.cell;
          f.sol += sol;
          sum += sol;
          if (c.cell === CELL.activating) f.activating += c.stake;
          else if (c.cell === CELL.deactivating) f.deactivating += c.stake;
          else if (c.cell === CELL.idle) f.idle += sol;
          else if (c.cell === CELL.wallet) f.wallet += sol;
        });
        set({ funds: [...funds], read, sum, slot });
        await sleep(60);
      }
    };
    await Promise.all(Array.from({ length: Math.min(WORKERS, chunks.length) }, (_, w) => worker(w)));
    set({ phase: "done", ms: performance.now() - t0, at: Date.now() });
    return true;
  } catch {
    set({ phase: "busy" });
    return false;
  } finally {
    running = false;
  }
}
