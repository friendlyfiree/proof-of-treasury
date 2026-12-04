"use client";

import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import * as f from "@/lib/format";

export type LiveCheck = { coin: string; unit: string; chain: "solana" | "bitcoin"; addresses: string[]; fixed: number; receipt: number };
type Line = { text: string; tone?: "ok" | "warn" | "dim" | "bad" };
type Progress = { label: string; read: number; of: number; sum: number; unit: string };
type Result = { ok: boolean; at: string };

const CHAIN = { solana: "Solana", bitcoin: "Bitcoin" } as const;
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

/**
 * VERIFY LIVE: the visitor's browser re-reads every attributed address straight from the chain and adds them up,
 * then compares the sum with the receipt. Solana through the site's read-only RPC proxy, Bitcoin from Blockstream and mempool.space.
 */
export function VerifyLive({ checks }: { checks: LiveCheck[] }) {
  const [state, setState] = useState<"idle" | "running" | "done" | "error">("idle");
  const [lines, setLines] = useState<Line[]>([]);
  const [prog, setProg] = useState<Progress | null>(null);
  const [result, setResult] = useState<Result | null>(null);
  const [target, setTarget] = useState<Element | null>(null);
  const run = useRef(0);
  const total = checks.reduce((n, c) => n + c.addresses.length, 0);
  const chains = [...new Set(checks.map((c) => CHAIN[c.chain]))].join(" and ");
  const auto = useRef<() => void>(() => {});

  // VERIFY <TICKER> from the command line opens the receipt with ?verify=1: start once the receipt has printed and been stamped
  useEffect(() => {
    if (new URLSearchParams(window.location.search).get("verify") !== "1") return;
    const quick = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const t = setTimeout(() => auto.current(), quick ? 300 : 3600);
    return () => clearTimeout(t);
  }, []);

  if (!checks.length) return null;

  const log = (l: Line) => setLines((ls) => [...ls, l]);

  async function solana(c: LiveCheck, id: number): Promise<{ sum: number; at: string }> {
    log({ text: `> connecting to Solana mainnet` });
    const slot = await rpc<number>("getSlot", [{ commitment: "confirmed" }]);
    log({ text: `> slot ${slot.toLocaleString("en-US")}`, tone: "dim" });
    let lamports = 0;
    let read = 0;
    for (let i = 0; i < c.addresses.length; i += 25) {
      if (run.current !== id) throw new Error("stopped");
      const batch = c.addresses.slice(i, i + 25);
      const r = await rpc<{ value: ({ lamports: number } | null)[] }>("getMultipleAccounts", [batch, { encoding: "base64", dataSlice: { offset: 0, length: 0 }, commitment: "confirmed" }]);
      lamports += r.value.reduce((s, a) => s + (a?.lamports ?? 0), 0);
      read += batch.length;
      setProg({ label: `${c.unit} accounts`, read, of: c.addresses.length, sum: lamports / 1e9 + c.fixed, unit: c.unit });
      await sleep(160);
    }
    log({ text: `> read ${read} accounts`, tone: "dim" });
    return { sum: lamports / 1e9 + c.fixed, at: `SLOT ${slot.toLocaleString("en-US")}` };
  }

  async function bitcoin(c: LiveCheck, id: number): Promise<{ sum: number; at: string }> {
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
    return { sum: sats / 1e8, at: `BLOCK ${tip.toLocaleString("en-US")}` };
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
      for (const c of checks) {
        setProg({ label: `${c.unit} accounts`, read: 0, of: c.addresses.length, sum: 0, unit: c.unit });
        const r = c.chain === "solana" ? await solana(c, id) : await bitcoin(c, id);
        at ||= r.at;
        const diff = r.sum - c.receipt;
        const same = Math.abs(diff) <= Math.max(TOLERANCE * c.receipt, 1e-8);
        all &&= same;
        log({ text: `  found    ${f.sol(r.sum, "detailed")} ${c.unit}` });
        log({ text: `  receipt  ${f.sol(c.receipt, "detailed")} ${c.unit}  (${Math.abs(diff) < 0.005 ? "exact" : `${diff > 0 ? "+" : ""}${f.sol(diff, "detailed")}`})`, tone: "dim" });
        log(same ? { text: `  ✓ matches the receipt`, tone: "ok" } : { text: `  ≠ changed since the daily snapshot: coins moved after it was read`, tone: "warn" });
      }
      const now = new Date().toISOString().slice(11, 16);
      setResult({ ok: all, at: `${at} · ${now} UTC` });
      setState("done");
      const el = document.querySelector("[data-live-stamp]");
      if (el) {
        const box = el.getBoundingClientRect();
        if (box.top < 0 || box.bottom > window.innerHeight) el.scrollIntoView({ behavior: "smooth", block: "center" });
        setTimeout(() => setTarget(el), box.top < 0 || box.bottom > window.innerHeight ? 600 : 150);
      }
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
            Your browser reads every one of these addresses from {chains} right now and adds them up. No snapshot, no trust.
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
                <span className="tabular-nums">
                  {f.sol(prog.sum, "detailed")} {prog.unit}
                </span>
              </div>
              <div className="mt-1 h-1 bg-muted">
                <div className="h-full bg-verified transition-[width] duration-150" style={{ width: `${(prog.read / Math.max(prog.of, 1)) * 100}%` }} />
              </div>
            </div>
          ) : null}
          {state !== "running" ? (
            <button type="button" onClick={start} className="mt-3 text-[12px] tracking-wider text-accent hover:underline">
              RUN AGAIN
            </button>
          ) : null}
        </div>
      )}
      {target && result
        ? createPortal(
            <div className={`rc-stamp-live border-[3px] border-double px-2.5 py-1 text-center uppercase mix-blend-multiply ${result.ok ? "border-[#1f5fbf] text-[#1f5fbf]" : "border-[#b46a00] text-[#b46a00]"}`}>
              <div className="text-[13px] leading-tight font-bold tracking-[0.12em]">{result.ok ? "Re-checked live" : "Changed since snapshot"}</div>
              <div className="text-[12px] font-semibold tracking-[0.12em]">{result.at}</div>
            </div>,
            target,
          )
        : null}
    </div>
  );
}
