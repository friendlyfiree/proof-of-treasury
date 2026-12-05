"use client";

import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import * as f from "@/lib/format";
import { LIVE_EVM, readEvm } from "@/lib/live-read";
import type { LiveLst } from "@/lib/receipt";
import { POOL_SUPPLY_OFFSET, POOL_TOTAL_OFFSET } from "@/lib/stake-pools";

export type LiveCheck = { coin: string; unit: string; chain: "solana" | "bitcoin" | "evm"; addresses: string[]; lst: LiveLst[]; receipt: number };
type Line = { text: string; tone?: "ok" | "warn" | "dim" | "bad" };
type Progress = { label: string; read: number; of: number; sum: number | null; unit: string };
/** What one chain's read found: the sum, where it was read, LST token accounts read and any rate taken from the daily read. */
type Found = { sum: number; at: string; lstRead: number; daily: string[] };
type Row = { unit: string; chain: string; read: number; lstRead: number; found: number; receipt: number; same: boolean; daily: string[] };
type Result = { ok: boolean; at: string; time: string; rows: Row[] };
type Ctx<T> = { context: { slot: number }; value: T[] };
type TokenAccount = { data: { parsed?: { info?: { mint: string; owner: string; tokenAmount: { amount: string; decimals: number } } } } } | null;

const chainName = (c: LiveCheck) => (c.chain === "solana" ? "Solana" : c.chain === "bitcoin" ? "Bitcoin" : (LIVE_EVM[c.coin] ?? c.coin));
// staking rewards and small moves land between daily snapshots: within half a percent counts as the same holdings
const TOLERANCE = 0.005;
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** Two public Esplora APIs with the same answers: Blockstream first, mempool.space when it refuses. A burst can get 429s, so back off and retry. */
const ESPLORA = ["https://blockstream.info/api", "https://mempool.space/api"];
async function esplora<T>(path: string): Promise<T> {
  for (let attempt = 0; ; attempt++) {
    try {
      const r = await fetch(`${ESPLORA[attempt % 2]}/${path}`);
      if (r.ok) return (await r.json()) as T;
      if (attempt >= 4) throw new Error(`Bitcoin API ${r.status}`);
    } catch (err) {
      if (attempt >= 4) throw err;
    }
    await sleep(400 * (attempt + 1));
  }
}

async function rpc<T>(method: string, params: unknown[]): Promise<T> {
  const res = await fetch("/api/rpc", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }) });
  const j = (await res.json()) as { result?: T; error?: { message: string } };
  if (!j.result) throw new Error(j.error?.message ?? `RPC ${res.status}`);
  return j.result;
}

const amount = (n: number) => f.sol(n, "detailed");
const pct = (d: number, of: number) => `${d >= 0 ? "+" : "−"}${Math.abs(of ? (d / of) * 100 : 0).toFixed(2)}%`;
const diffText = (found: number, receipt: number) => (Math.abs(found - receipt) < 0.005 ? "exact" : `${found > receipt ? "+" : "−"}${amount(Math.abs(found - receipt))} (${pct(found - receipt, receipt)})`);
const utc = (iso: string) => `${f.day(iso)}, ${iso.slice(11, 16)} UTC`;

/** u64 little-endian values from a base64 account slice. */
function u64s(b64: string, count: number): bigint[] {
  const bytes = Uint8Array.from(atob(b64), (ch) => ch.charCodeAt(0));
  const view = new DataView(bytes.buffer);
  return Array.from({ length: count }, (_, i) => (bytes.length >= (i + 1) * 8 ? view.getBigUint64(i * 8, true) : BigInt(0)));
}

/**
 * VERIFY LIVE: the visitor's browser re-reads every attributed address straight from the chain and adds them up,
 * then compares the sum with the receipt and prints the result as a slip with a stamp.
 * Solana through the site's read-only RPC proxy, Bitcoin from Blockstream and mempool.space, EVM chains and Hyperliquid from public nodes.
 */
export function VerifyLive({ checks, name }: { checks: LiveCheck[]; name: string }) {
  const [state, setState] = useState<"idle" | "running" | "done" | "error">("idle");
  const [lines, setLines] = useState<Line[]>([]);
  const [prog, setProg] = useState<Progress | null>(null);
  const [result, setResult] = useState<Result | null>(null);
  const [target, setTarget] = useState<Element | null>(null);
  const run = useRef(0);
  const total = checks.reduce((n, c) => n + c.addresses.length, 0);
  const chains = [...new Set(checks.map(chainName))].join(" and ");
  const hasLst = checks.some((c) => c.lst.length > 0);
  const auto = useRef<() => void>(() => {});

  // VERIFY <TICKER> from the command line opens the receipt with ?verify=1: start once the page has settled
  useEffect(() => {
    if (new URLSearchParams(window.location.search).get("verify") !== "1") return;
    const quick = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const t = setTimeout(() => auto.current(), quick ? 300 : 1800);
    return () => clearTimeout(t);
  }, []);

  if (!checks.length) return null;

  const log = (l: Line) => setLines((ls) => [...ls, l]);

  async function solana(c: LiveCheck, id: number): Promise<Found> {
    log({ text: `> connecting to Solana mainnet` });
    let lamports = 0;
    let read = 0;
    let slot = 0;
    for (let i = 0; i < c.addresses.length; i += 25) {
      if (run.current !== id) throw new Error("stopped");
      const batch = c.addresses.slice(i, i + 25);
      const r = await rpc<Ctx<{ lamports: number } | null>>("getMultipleAccounts", [batch, { encoding: "base64", dataSlice: { offset: 0, length: 0 }, commitment: "confirmed" }]);
      slot = Math.max(slot, r.context.slot);
      lamports += r.value.reduce((s, a) => s + (a?.lamports ?? 0), 0);
      read += batch.length;
      setProg({ label: "wallets and stake accounts", read, of: c.addresses.length, sum: lamports / 1e9, unit: c.unit });
      await sleep(160);
    }
    log({ text: `> read ${read} wallets and stake accounts: ${amount(lamports / 1e9)} SOL`, tone: "dim" });
    if (!c.lst.length) return { sum: lamports / 1e9, at: `SOLANA SLOT ${slot.toLocaleString("en-US")}`, lstRead: 0, daily: [] };

    // Liquid staking tokens: re-read each token account, and the stake pool's SOL per token where the token has one.
    const pools = [...new Set(c.lst.map((l) => l.pool).filter((p): p is string => !!p))];
    const rates = new Map<string, number>();
    if (pools.length) {
      const r = await rpc<Ctx<{ data: [string, string] } | null>>("getMultipleAccounts", [pools, { encoding: "base64", dataSlice: { offset: POOL_TOTAL_OFFSET, length: POOL_SUPPLY_OFFSET + 8 - POOL_TOTAL_OFFSET }, commitment: "confirmed" }]);
      slot = Math.max(slot, r.context.slot);
      r.value.forEach((a, i) => {
        if (!a) return;
        const [total, supply] = u64s(a.data[0], 2);
        if (total > BigInt(0) && supply > BigInt(0)) rates.set(pools[i], Number(total) / Number(supply));
      });
    }
    const bySymbol = new Map<string, { tokens: number; sol: number; rate: number; live: boolean }>();
    const daily = new Set<string>();
    let lst = 0;
    let lstRead = 0;
    for (let i = 0; i < c.lst.length; i += 25) {
      if (run.current !== id) throw new Error("stopped");
      const batch = c.lst.slice(i, i + 25);
      const r = await rpc<Ctx<TokenAccount>>("getMultipleAccounts", [batch.map((l) => l.account), { encoding: "jsonParsed", commitment: "confirmed" }]);
      slot = Math.max(slot, r.context.slot);
      batch.forEach((l, j) => {
        const info = r.value[j]?.data.parsed?.info;
        // a closed account, or one that no longer holds this token for this owner, counts as zero
        const tokens = info && info.mint === l.mint && info.owner === l.owner ? Number(BigInt(info.tokenAmount.amount)) / 10 ** info.tokenAmount.decimals : 0;
        const live = l.pool ? rates.get(l.pool) : undefined;
        const rate = live ?? l.rate;
        if (live === undefined) daily.add(`${l.symbol} at ${rate.toFixed(4)} SOL, the ${l.pool ? "stake pool" : "CoinGecko"} rate of ${utc(l.rate_at)}`);
        const s = bySymbol.get(l.symbol) ?? { tokens: 0, sol: 0, rate, live: live !== undefined };
        s.tokens += tokens;
        s.sol += tokens * rate;
        bySymbol.set(l.symbol, s);
        lst += tokens * rate;
      });
      lstRead += batch.length;
      setProg({ label: "liquid staking token accounts", read: lstRead, of: c.lst.length, sum: lamports / 1e9 + lst, unit: c.unit });
      await sleep(160);
    }
    for (const [symbol, s] of bySymbol) {
      log({ text: `> ${symbol} ${amount(s.tokens)} x ${s.rate.toFixed(4)} = ${amount(s.sol)} SOL (${s.live ? "pool rate read now" : "rate from the daily read"})`, tone: "dim" });
    }
    return { sum: lamports / 1e9 + lst, at: `SOLANA SLOT ${slot.toLocaleString("en-US")}`, lstRead, daily: [...daily] };
  }

  async function bitcoin(c: LiveCheck, id: number): Promise<Found> {
    log({ text: `> connecting to Bitcoin (Blockstream, mempool.space)` });
    const tip = await esplora<number>("blocks/tip/height");
    log({ text: `> block ${tip.toLocaleString("en-US")}`, tone: "dim" });
    let sats = 0;
    let read = 0;
    const queue = [...c.addresses];
    await Promise.all(
      Array.from({ length: 6 }, async () => {
        for (let a = queue.shift(); a; a = queue.shift()) {
          if (run.current !== id) throw new Error("stopped");
          const j = await esplora<{ chain_stats: { funded_txo_sum: number; spent_txo_sum: number } }>(`address/${a}`);
          sats += j.chain_stats.funded_txo_sum - j.chain_stats.spent_txo_sum;
          read++;
          setProg({ label: "BTC addresses", read, of: c.addresses.length, sum: sats / 1e8, unit: "BTC" });
        }
      }),
    );
    log({ text: `> read ${read} addresses`, tone: "dim" });
    return { sum: sats / 1e8, at: `BITCOIN BLOCK ${tip.toLocaleString("en-US")}`, lstRead: 0, daily: [] };
  }

  async function evm(c: LiveCheck, id: number): Promise<Found> {
    log({ text: `> connecting to ${chainName(c)} (public nodes)` });
    const sum = await readEvm(c.coin, c.addresses, (done) => {
      if (run.current === id) setProg({ label: `${c.unit} addresses`, read: done, of: c.addresses.length, sum: null, unit: c.unit });
    });
    if (run.current !== id) throw new Error("stopped");
    log({ text: `> read ${c.addresses.length} addresses`, tone: "dim" });
    return { sum, at: `${chainName(c).toUpperCase()}, LATEST BLOCK`, lstRead: 0, daily: [] };
  }

  async function start() {
    const id = ++run.current;
    setState("running");
    setLines([]);
    setResult(null);
    setTarget(null);
    try {
      let all = true;
      let at = "";
      const rows: Row[] = [];
      for (const c of checks) {
        setProg({ label: `${c.unit} addresses`, read: 0, of: c.addresses.length, sum: c.chain === "evm" ? null : 0, unit: c.unit });
        const r = c.chain === "solana" ? await solana(c, id) : c.chain === "bitcoin" ? await bitcoin(c, id) : await evm(c, id);
        at ||= r.at;
        const diff = r.sum - c.receipt;
        const same = Math.abs(diff) <= Math.max(TOLERANCE * c.receipt, 1e-8);
        all &&= same;
        rows.push({ unit: c.unit, chain: chainName(c), read: c.addresses.length, lstRead: r.lstRead, found: r.sum, receipt: c.receipt, same, daily: r.daily });
        log({ text: `  found    ${amount(r.sum)} ${c.unit}` });
        log({ text: `  receipt  ${amount(c.receipt)} ${c.unit}`, tone: "dim" });
        log({ text: `  diff     ${diffText(r.sum, c.receipt)}, tolerance ±${TOLERANCE * 100}%`, tone: "dim" });
        log(
          same
            ? { text: `  ✓ within ${TOLERANCE * 100}% of the receipt`, tone: "ok" }
            : { text: `  ≠ the balance at these addresses changed by more than ${TOLERANCE * 100}% since the daily read`, tone: "warn" },
        );
      }
      const time = new Date().toISOString().slice(11, 19);
      setResult({ ok: all, at, time, rows });
      setState("done");
      const el = document.querySelector("[data-live-stamp]");
      if (el) setTimeout(() => setTarget(el), 2600);
    } catch (err) {
      if (run.current !== id) return;
      log({ text: `x ${(err as Error).message}. Try again in a moment.`, tone: "bad" });
      setState("error");
    }
  }

  auto.current = start;
  const tone = { ok: "text-verified", warn: "text-partial", dim: "text-muted-foreground", bad: "text-negative" };
  return (
    <div className="border border-border bg-card/80">
      <div className="flex items-center justify-between border-b border-border px-3 py-2 text-[12px] tracking-[0.16em] text-muted-foreground uppercase">
        <span className="flex items-center gap-2">
          <span className={`size-1.5 ${state === "running" ? "live-dot bg-positive" : "bg-border-strong"}`} aria-hidden="true" />
          Verify live on {chains}
        </span>
        <span>{total.toLocaleString("en-US")} addresses</span>
      </div>
      {state === "idle" ? (
        <div className="flex flex-wrap items-center gap-4 px-3 py-3">
          <button type="button" onClick={start} className="flex h-10 items-center border border-verified/60 bg-verified/10 px-4 text-[12px] font-semibold tracking-wider text-verified hover:bg-verified/20">
            &#9654; VERIFY LIVE
          </button>
          <p className="max-w-sm font-sans text-[12.5px] leading-snug text-muted-foreground">
            Your browser re-reads these addresses{hasLst ? " and their liquid staking tokens" : ""} on {chains} right now, adds them up and compares the sum with this receipt.
          </p>
        </div>
      ) : (
        <div className="px-3 py-3 font-mono text-[12px] leading-relaxed" aria-live="polite">
          {lines.map((l, i) => (
            <div key={i} className={`whitespace-pre-wrap ${l.tone ? tone[l.tone] : ""}`}>
              {l.text}
            </div>
          ))}
          {state === "running" && prog ? (
            <div className="mt-1">
              <div className="flex justify-between gap-3">
                <span className="text-muted-foreground">
                  &gt; reading {prog.label} {prog.read}/{prog.of}
                </span>
                {prog.sum !== null ? (
                  <span className="tabular-nums">
                    {amount(prog.sum)} {prog.unit}
                  </span>
                ) : null}
              </div>
              <div className="mt-1 h-1 bg-muted">
                <div className="h-full bg-verified transition-[width] duration-150" style={{ width: `${(prog.read / Math.max(prog.of, 1)) * 100}%` }} />
              </div>
            </div>
          ) : null}
          {result ? <Slip name={name} result={result} /> : null}
          {state !== "running" ? (
            <button type="button" onClick={start} className="mt-3 text-[12px] tracking-wider text-accent hover:underline">
              RUN AGAIN
            </button>
          ) : null}
        </div>
      )}
      {target && result
        ? createPortal(
            <div className={`vl-tag border bg-card px-2.5 py-1 text-center uppercase ${result.ok ? "border-link/40 text-link" : "border-partial/40 text-partial"}`}>
              <div className="text-[13px] leading-tight font-bold tracking-[0.12em]">{result.ok ? "Re-checked live" : "Changed since snapshot"}</div>
              <div className="text-[12px] font-semibold tracking-[0.12em]">
                {result.at} · {result.time.slice(0, 5)} UTC
              </div>
            </div>,
            target,
          )
        : null}
    </div>
  );
}

/** The result as a thermal slip: it feeds out of the panel's slot line by line, then the stamp lands. */
function Slip({ name, result }: { name: string; result: Result }) {
  const rule = "- ".repeat(19);
  return (
    <div className="mt-4" key={result.time}>
      <div className="vl-slot mx-auto max-w-[380px]" aria-hidden="true">
        <span className="vl-led" />
      </div>
      <div className="vl-feed relative mx-auto max-w-[360px]">
        <div className="vl-paper px-4 pt-3 text-[12px] leading-[1.55]">
          <div className="text-center font-semibold tracking-[0.2em]">POT · LIVE CHECK</div>
          <div className="truncate text-center">{name}</div>
          <div className="text-center text-[#5b6069]">
            {result.at} · {result.time} UTC
          </div>
          <div className="overflow-hidden text-[#9a9ea6] whitespace-nowrap">{rule}</div>
          {result.rows.map((r) => (
            <div key={r.unit + r.chain} className="mb-1">
              <div className="font-semibold">
                {r.unit} on {r.chain}
              </div>
              <Pair l="Addresses read" r={r.read.toLocaleString("en-US")} />
              {r.lstRead ? <Pair l="LST accounts read" r={r.lstRead.toLocaleString("en-US")} /> : null}
              <Pair l="Found now" r={`${amount(r.found)}`} />
              <Pair l="Receipt said" r={`${amount(r.receipt)}`} />
              <Pair l="Difference" r={diffText(r.found, r.receipt)} />
              <Pair l="Tolerance" r={`±${TOLERANCE * 100}%`} />
              {r.daily.map((d) => (
                <div key={d} className="text-[#5b6069]">
                  * {d}
                </div>
              ))}
            </div>
          ))}
          <div className="overflow-hidden text-[#9a9ea6] whitespace-nowrap">{rule}</div>
          <div className="pb-1 text-center text-[#5b6069]">Read by your browser, just now.</div>
          <div className={`vl-stamp mx-auto mt-2 mb-1 w-fit border-[3px] border-double px-3 py-1 text-center uppercase mix-blend-multiply ${result.ok ? "border-[#1f5fbf] text-[#1f5fbf]" : "border-[#b46a00] text-[#b46a00]"}`}>
            <div className="text-[15px] leading-tight font-bold tracking-[0.14em]">{result.ok ? "Re-checked live" : "Changed since snapshot"}</div>
            <div className="text-[12px] font-semibold tracking-[0.12em]">{result.ok ? `within ${TOLERANCE * 100}% of the receipt` : "moved after the daily read"}</div>
          </div>
        </div>
      </div>
    </div>
  );
}

function Pair({ l, r }: { l: string; r: string }) {
  return (
    <div className="flex justify-between gap-3 tabular-nums">
      <span>{l}</span>
      <span>{r}</span>
    </div>
  );
}
