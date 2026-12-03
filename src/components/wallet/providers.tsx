"use client";

import { ConnectionProvider, WalletProvider, useWallet } from "@solana/wallet-adapter-react";
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { SIWS_STATEMENT, siwsMessage } from "@/lib/siws";

type Auth = {
  /** wallet address of the signed-in session, if any */
  session: string | null;
  busy: boolean;
  error: string | null;
  signIn: () => Promise<void>;
  signOut: () => Promise<void>;
  pickerOpen: boolean;
  setPickerOpen: (v: boolean) => void;
};

const AuthContext = createContext<Auth | null>(null);

export function useAuth(): Auth {
  const a = useContext(AuthContext);
  if (!a) throw new Error("useAuth outside <Providers>");
  return a;
}

const toB64 = (b: Uint8Array) => btoa(Array.from(b, (c) => String.fromCharCode(c)).join(""));

function AuthProvider({ children }: { children: ReactNode }) {
  const { publicKey, signMessage, signIn: walletSignIn, connected } = useWallet();
  const [session, setSession] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pickerOpen, setPickerOpen] = useState(false);

  useEffect(() => {
    fetch("/api/auth/session")
      .then((r) => r.json())
      .then((d: { address: string | null }) => setSession(d.address))
      .catch(() => setSession(null));
  }, []);

  const signOut = useCallback(async () => {
    await fetch("/api/auth/logout", { method: "POST" });
    setSession(null);
  }, []);

  // A session belongs to one wallet: switching accounts in the wallet ends it.
  useEffect(() => {
    if (session && connected && publicKey && publicKey.toBase58() !== session) void signOut();
  }, [session, connected, publicKey, signOut]);

  const signIn = useCallback(async () => {
    if (!publicKey) {
      setPickerOpen(true);
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const n = (await (await fetch("/api/auth/nonce")).json()) as { nonce: string; issuedAt: string; domain: string; uri: string };
      let address = publicKey.toBase58();
      let message: Uint8Array;
      let signature: Uint8Array;
      if (walletSignIn) {
        // Wallets with Sign In With Solana show a dedicated, readable prompt.
        const out = await walletSignIn({ ...n, statement: SIWS_STATEMENT, version: "1", chainId: "mainnet", address });
        address = out.account.address;
        message = out.signedMessage;
        signature = out.signature;
      } else if (signMessage) {
        message = new TextEncoder().encode(siwsMessage({ ...n, address, statement: SIWS_STATEMENT }));
        signature = await signMessage(message);
      } else {
        throw new Error("This wallet cannot sign messages");
      }
      const res = await fetch("/api/auth/verify", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ address, message: toB64(message), signature: toB64(signature) }),
      });
      const out = (await res.json()) as { address?: string; error?: string };
      if (!res.ok || !out.address) throw new Error(out.error ?? "Sign-in failed");
      setSession(out.address);
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      setError(/reject|cancel|declin/i.test(msg) ? "Request cancelled in the wallet" : msg);
    } finally {
      setBusy(false);
    }
  }, [publicKey, walletSignIn, signMessage]);

  const value = useMemo(() => ({ session, busy, error, signIn, signOut, pickerOpen, setPickerOpen }), [session, busy, error, signIn, signOut, pickerOpen]);
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

/** Wallet Standard detection (Phantom, Solflare, Backpack and others) plus our SIWS session. RPC goes through /api/rpc. */
export function Providers({ children }: { children: ReactNode }) {
  const endpoint = useMemo(() => (typeof window === "undefined" ? "http://localhost/api/rpc" : `${window.location.origin}/api/rpc`), []);
  return (
    <ConnectionProvider endpoint={endpoint} config={{ commitment: "confirmed" }}>
      <WalletProvider wallets={[]} autoConnect onError={(e) => console.warn("wallet:", e.message)}>
        <AuthProvider>{children}</AuthProvider>
      </WalletProvider>
    </ConnectionProvider>
  );
}
