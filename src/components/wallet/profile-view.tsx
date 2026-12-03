"use client";

import { useWallet } from "@solana/wallet-adapter-react";
import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import { Panel } from "@/components/terminal/panel";
import * as f from "@/lib/format";
import { useAuth } from "./providers";
import { type Seen, WatchStar, useWatchlist } from "./watchlist";

export type ProfileEntity = {
  id: string;
  name: string;
  ticker: string | null;
  kind: "etf" | "company";
  disclosed: number | null;
  onchain: number | null;
  coverage: number | null;
};
export type ProfileValidator = { name: string | null; funds: { id: string; label: string; sol: number }[] };

type StakeData = { address: string; sol: number; stake: { address: string; sol: number; voter: string | null; status: string }[] };

const th = "h-7 px-3 text-left text-[10px] font-medium uppercase tracking-[0.12em] text-muted-foreground whitespace-nowrap";
const thNum = `${th} text-right`;
const td = "px-3 py-1.5 align-middle whitespace-nowrap";
const tdNum = `${td} text-right tabular-nums`;
const btn = "inline-flex h-7 items-center border px-3 text-[11px] font-semibold tracking-wider";

function Delta({ now, then }: { now: number | null; then: number | null | undefined }) {
  if (now === null || then === null || then === undefined) return <span className="text-dim">--</span>;
  const d = now - then;
  if (Math.abs(d) < 0.5) return <span className="text-muted-foreground">no change</span>;
  return <span className={d > 0 ? "text-positive" : "text-negative"}>{`${d > 0 ? "+" : ""}${f.sol(d)}`}</span>;
}

function Account() {
  const { publicKey, wallet } = useWallet();
  const { session, signIn, signOut, busy, error, setPickerOpen } = useAuth();
  if (!publicKey) {
    return (
      <div className="grid gap-4 px-4 py-4 md:grid-cols-[1fr_auto] md:items-center">
        <div className="font-sans">
          <p className="text-[18px] font-medium">Connect a Solana wallet to open your profile.</p>
          <p className="mt-1 text-[13px] text-muted-foreground">
            Follow funds and companies, see what changed since your last visit and compare your own stake with where the funds stake.
          </p>
        </div>
        <button type="button" onClick={() => setPickerOpen(true)} className={`${btn} h-9 border-accent bg-accent text-accent-foreground hover:brightness-110`}>
          CONNECT WALLET
        </button>
      </div>
    );
  }
  const address = publicKey.toBase58();
  return (
    <div className="grid divide-border sm:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)_minmax(0,1fr)] sm:divide-x">
      <div className="min-w-0 px-4 py-3">
        <p className="text-[10px] uppercase tracking-[0.16em] text-muted-foreground">Wallet{wallet ? `, ${wallet.adapter.name}` : ""}</p>
        <a href={`https://solscan.io/account/${address}`} target="_blank" rel="noopener noreferrer" className="mt-1.5 block truncate text-[15px] text-foreground hover:underline">
          {address}
        </a>
      </div>
      <div className="px-4 py-3">
        <p className="text-[10px] uppercase tracking-[0.16em] text-muted-foreground">Session</p>
        <div className="mt-1.5 flex flex-wrap items-center gap-3">
          {session ? (
            <>
              <span className="text-[13px] text-positive">SIGNED IN</span>
              <button type="button" onClick={() => void signOut()} className={`${btn} border-border-strong text-muted-foreground hover:text-foreground`}>
                SIGN OUT
              </button>
            </>
          ) : (
            <button type="button" disabled={busy} onClick={() => void signIn()} className={`${btn} border-accent bg-accent-soft text-accent hover:bg-accent hover:text-accent-foreground`}>
              {busy ? "CHECK YOUR WALLET..." : "SIGN IN WITH SOLANA"}
            </button>
          )}
        </div>
        {error ? <p className="mt-1.5 font-sans text-[11px] text-negative">{error}</p> : null}
      </div>
      <div className="px-4 py-3">
        <p className="text-[10px] uppercase tracking-[0.16em] text-muted-foreground">Plan</p>
        <p className="mt-1.5 text-[13px]">FREE</p>
      </div>
    </div>
  );
}

function Watchlist({ entities }: { entities: ProfileEntity[] }) {
  const { ids, seen, ready, markSeen } = useWatchlist();
  const byId = useMemo(() => new Map(entities.map((e) => [e.id, e])), [entities]);
  // Changes are shown against the figures from the previous visit, captured once before we update them.
  const baseline = useRef<Record<string, Seen> | null>(null);
  const [, force] = useState(0);

  useEffect(() => {
    if (!ready || baseline.current) return;
    baseline.current = seen;
    force((n) => n + 1);
    const now = new Date().toISOString();
    const update: Record<string, Seen> = {};
    for (const id of ids) {
      const e = byId.get(id);
      if (e) update[id] = { d: e.disclosed, o: e.onchain, at: now };
    }
    markSeen(update);
  }, [ready, seen, ids, byId, markSeen]);

  const list = ids.map((id) => byId.get(id)).filter((e): e is ProfileEntity => !!e);
  if (ready && list.length === 0) {
    return (
      <div className="px-4 py-4">
        <p className="font-sans text-[13px] text-muted-foreground">Nothing on your watchlist yet. Star any fund or company, for example:</p>
        <ul className="mt-3 grid gap-1.5 sm:grid-cols-2">
          {entities.slice(0, 8).map((e) => (
            <li key={e.id} className="flex items-center gap-2.5 text-[12px]">
              <WatchStar id={e.id} />
              <span className="w-12 font-semibold text-accent">{e.ticker ?? "--"}</span>
              <span className="truncate">{e.name}</span>
            </li>
          ))}
        </ul>
      </div>
    );
  }
  const base = baseline.current ?? {};
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-[12px]">
        <thead>
          <tr>
            <th className={th}></th>
            <th className={th}>Name</th>
            <th className={thNum}>Disclosed</th>
            <th className={thNum}>On-chain</th>
            <th className={thNum}>Since last visit</th>
          </tr>
        </thead>
        <tbody>
          {list.map((e) => (
            <tr key={e.id} className="border-t border-border hover:bg-muted/60">
              <td className={`${td} w-8`}>
                <WatchStar id={e.id} />
              </td>
              <td className={td}>
                <Link href={`/entity/${e.id}`} className="group flex items-baseline gap-2.5">
                  <span className="w-12 shrink-0 font-semibold text-accent">{e.ticker ?? "--"}</span>
                  <span className="max-w-[240px] truncate group-hover:underline">{e.name}</span>
                </Link>
              </td>
              <td className={tdNum}>{f.sol(e.disclosed)}</td>
              <td className={tdNum}>{f.sol(e.onchain)}</td>
              <td className={tdNum}>
                {base[e.id] ? (
                  <span title={`Compared with ${f.day(base[e.id].at)}`}>
                    <Delta now={e.onchain ?? e.disclosed} then={e.onchain !== null ? base[e.id].o : base[e.id].d} />
                  </span>
                ) : (
                  <span className="text-dim">first visit</span>
                )}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className="border-t border-border px-3 py-2 font-sans text-[11px] text-dim">Saved in this browser. On-chain figures are used where the fund has attributed wallets.</p>
    </div>
  );
}

function YourStake({ validators }: { validators: Record<string, ProfileValidator> }) {
  const { session, signIn, busy } = useAuth();
  const [data, setData] = useState<StakeData | null>(null);
  const [err, setErr] = useState<string | null>(null);

  useEffect(() => {
    if (!session) {
      setData(null);
      return;
    }
    setErr(null);
    fetch("/api/me/stake")
      .then(async (r) => (r.ok ? ((await r.json()) as StakeData) : Promise.reject(new Error(((await r.json()) as { error: string }).error))))
      .then(setData)
      .catch((e: Error) => setErr(e.message));
  }, [session]);

  if (!session) {
    return (
      <div className="px-4 py-4 font-sans text-[13px] text-muted-foreground">
        <p>Sign in to read your stake accounts on Solana and see which of your validators also hold ETF and treasury stake.</p>
        <button type="button" disabled={busy} onClick={() => void signIn()} className={`${btn} mt-3 border-accent bg-accent-soft font-mono text-accent hover:bg-accent hover:text-accent-foreground`}>
          {busy ? "CHECK YOUR WALLET..." : "SIGN IN WITH SOLANA"}
        </button>
      </div>
    );
  }
  if (err) return <p className="px-4 py-4 font-sans text-[12px] text-negative">{err}</p>;
  if (!data) return <p className="px-4 py-4 text-[12px] text-muted-foreground">READING MAINNET...</p>;

  const byVoter = new Map<string, number>();
  for (const s of data.stake) if (s.voter && s.status === "active") byVoter.set(s.voter, (byVoter.get(s.voter) ?? 0) + s.sol);
  const staked = data.stake.reduce((a, s) => a + s.sol, 0);
  const shared = [...byVoter.keys()].filter((v) => validators[v]?.funds.length);

  return (
    <div>
      <div className="grid grid-cols-2 divide-x divide-border border-b border-border">
        <div className="px-4 py-3">
          <p className="text-[10px] uppercase tracking-[0.16em] text-muted-foreground">Wallet SOL</p>
          <p className="mt-1 text-[18px] tabular-nums">{f.sol(data.sol, "detailed")}</p>
        </div>
        <div className="px-4 py-3">
          <p className="text-[10px] uppercase tracking-[0.16em] text-muted-foreground">In stake accounts</p>
          <p className="mt-1 text-[18px] tabular-nums">{f.sol(staked, "detailed")}</p>
        </div>
      </div>
      {byVoter.size === 0 ? (
        <p className="px-4 py-3 font-sans text-[12px] text-muted-foreground">No active stake accounts with this wallet as withdraw authority.</p>
      ) : (
        <>
          <p className="px-4 py-2.5 font-sans text-[12px] text-muted-foreground">
            {shared.length > 0
              ? `${shared.length} of your ${byVoter.size} validators also hold stake from tracked funds and companies.`
              : `None of your ${byVoter.size} validators hold stake from tracked funds and companies.`}
          </p>
          <table className="w-full text-[12px]">
            <thead>
              <tr>
                <th className={th}>Validator</th>
                <th className={thNum}>Your SOL</th>
                <th className={th}>Funds there</th>
              </tr>
            </thead>
            <tbody>
              {[...byVoter.entries()]
                .sort((a, b) => b[1] - a[1])
                .map(([voter, sol]) => {
                  const v = validators[voter];
                  return (
                    <tr key={voter} className="border-t border-border">
                      <td className={`${td} max-w-[160px] truncate`} title={voter}>
                        {v?.name ?? f.shortAddress(voter)}
                      </td>
                      <td className={tdNum}>{f.sol(sol, "detailed")}</td>
                      <td className={`${td} whitespace-normal`}>
                        {v?.funds.length ? (
                          v.funds.map((x) => (
                            <Link key={x.id} href={`/entity/${x.id}`} className="mr-2 text-accent hover:underline" title={`${f.sol(x.sol)} SOL`}>
                              {x.label}
                            </Link>
                          ))
                        ) : (
                          <span className="text-dim">none tracked</span>
                        )}
                      </td>
                    </tr>
                  );
                })}
            </tbody>
          </table>
        </>
      )}
    </div>
  );
}

export function ProfileView({ entities, validators }: { entities: ProfileEntity[]; validators: Record<string, ProfileValidator> }) {
  return (
    <div className="grid grid-cols-1 gap-3 xl:grid-cols-12">
      <Panel code="ACCT" title="Profile" meta="Sign In With Solana, no password, no email" className="xl:col-span-12" i={0}>
        <Account />
      </Panel>
      <Panel code="WATCH" title="Watchlist" meta="Changes since your last visit" className="xl:col-span-7" i={1}>
        <Watchlist entities={entities} />
      </Panel>
      <Panel code="STK" title="Your stake vs the funds" meta="Read live from Solana mainnet" className="xl:col-span-5" i={2}>
        <YourStake validators={validators} />
      </Panel>
    </div>
  );
}
