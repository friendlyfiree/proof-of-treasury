"use client";

import { WalletReadyState } from "@solana/wallet-adapter-base";
import { useWallet } from "@solana/wallet-adapter-react";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { shortAddress } from "@/lib/format";
import { useAuth } from "./providers";

const GET_WALLETS = [
  { name: "Phantom", url: "https://phantom.com/download" },
  { name: "Solflare", url: "https://solflare.com/download" },
  { name: "Backpack", url: "https://backpack.app/downloads" },
];

function Picker({ onClose }: { onClose: () => void }) {
  const { wallets, select } = useWallet();
  const installed = wallets.filter((w) => w.readyState === WalletReadyState.Installed || w.readyState === WalletReadyState.Loadable);
  const dialog = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    dialog.current?.querySelector("button")?.focus();
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  return (
    <div className="fixed inset-0 z-[90] flex items-start justify-center bg-black/70 px-4 pt-[18vh]" onMouseDown={onClose}>
      <div ref={dialog} role="dialog" aria-modal="true" aria-label="Connect a Solana wallet" className="w-full max-w-sm border border-border-strong bg-card shadow-2xl shadow-black" onMouseDown={(e) => e.stopPropagation()}>
        <div className="flex h-8 items-center justify-between border-b border-border bg-panel-head pr-2">
          <div className="flex items-center gap-2.5">
            <span className="flex h-8 items-center bg-accent px-2 text-[11px] font-semibold tracking-wider text-accent-foreground">WLT</span>
            <span className="text-[11px] uppercase tracking-[0.14em]">Connect a Solana wallet</span>
          </div>
          <button type="button" onClick={onClose} className="px-2 text-muted-foreground hover:text-foreground" aria-label="Close">
            ESC
          </button>
        </div>
        {installed.length > 0 ? (
          <ul>
            {installed.map((w) => (
              <li key={w.adapter.name} className="border-t border-border first:border-t-0">
                <button
                  type="button"
                  onClick={() => {
                    select(w.adapter.name);
                    onClose();
                  }}
                  className="flex w-full items-center gap-3 px-3 py-2.5 text-left text-[12px] hover:bg-accent-soft focus:bg-accent-soft focus:outline-none"
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={w.adapter.icon} alt="" width={20} height={20} className="size-5" />
                  <span className="flex-1 uppercase tracking-wider">{w.adapter.name}</span>
                  <span className="text-[10px] tracking-wider text-positive">DETECTED</span>
                </button>
              </li>
            ))}
          </ul>
        ) : (
          <div className="px-3 py-3 font-sans text-[12px] text-muted-foreground">
            <p>No Solana wallet found in this browser. Install one, then reload:</p>
            <ul className="mt-2 flex gap-3 font-mono uppercase tracking-wider">
              {GET_WALLETS.map((w) => (
                <li key={w.name}>
                  <a href={w.url} target="_blank" rel="noopener noreferrer" className="text-link hover:underline">
                    {w.name}
                  </a>
                </li>
              ))}
            </ul>
          </div>
        )}
        <p className="border-t border-border px-3 py-2 font-sans text-[11px] text-dim">
          Connecting only shares your public address. Signing in asks for a free signature, never a transaction.
        </p>
      </div>
    </div>
  );
}

function Menu({ onClose }: { onClose: () => void }) {
  const { publicKey, wallet, disconnect } = useWallet();
  const { session, signIn, signOut, busy } = useAuth();
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const onDown = (e: MouseEvent) => !ref.current?.contains(e.target as Node) && onClose();
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("mousedown", onDown);
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("mousedown", onDown);
      window.removeEventListener("keydown", onKey);
    };
  }, [onClose]);

  const item = "block w-full px-3 py-2 text-left text-[11px] uppercase tracking-wider hover:bg-accent-soft";
  return (
    <div ref={ref} className="absolute right-0 top-9 z-50 w-60 border border-border-strong bg-[#0a0c0f] shadow-2xl shadow-black/60">
      <div className="border-b border-border px-3 py-2 text-[11px]">
        <p className="text-muted-foreground">{wallet?.adapter.name}</p>
        <p className="mt-0.5 break-all text-foreground">{publicKey?.toBase58()}</p>
      </div>
      <Link href="/profile" onClick={onClose} className={item}>
        Profile
      </Link>
      {session ? (
        <button type="button" className={item} onClick={() => void signOut()}>
          Sign out
        </button>
      ) : (
        <button type="button" className={`${item} text-accent`} disabled={busy} onClick={() => void signIn()}>
          {busy ? "Waiting for wallet..." : "Sign in with Solana"}
        </button>
      )}
      <button
        type="button"
        className={`${item} border-t border-border text-muted-foreground`}
        onClick={() => {
          void signOut();
          void disconnect();
          onClose();
        }}
      >
        Disconnect
      </button>
    </div>
  );
}

/** Header wallet control: connect, then a menu with profile and sign-in. */
export function ConnectButton() {
  const { publicKey, connecting } = useWallet();
  const { session, pickerOpen, setPickerOpen } = useAuth();
  const [menu, setMenu] = useState(false);
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);

  const base = "flex h-8 items-center gap-2 border px-3 text-[11px] font-semibold tracking-wider";
  return (
    <div className="relative">
      {mounted && publicKey ? (
        <button type="button" onClick={() => setMenu((m) => !m)} aria-expanded={menu} className={`${base} border-border-strong bg-[#050607] text-foreground hover:border-accent`}>
          <span className={`size-1.5 ${session ? "bg-positive" : "bg-accent"}`} aria-hidden="true" />
          {shortAddress(publicKey.toBase58())}
          <span className="sr-only">{session ? "signed in" : "connected, not signed in"}</span>
        </button>
      ) : (
        <button type="button" onClick={() => setPickerOpen(true)} className={`${base} border-accent bg-accent-soft text-accent hover:bg-accent hover:text-accent-foreground`}>
          {connecting ? "CONNECTING..." : "CONNECT WALLET"}
        </button>
      )}
      {menu && publicKey ? <Menu onClose={() => setMenu(false)} /> : null}
      {pickerOpen ? <Picker onClose={() => setPickerOpen(false)} /> : null}
    </div>
  );
}
