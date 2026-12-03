"use client";

import { useConnection, useWallet } from "@solana/wallet-adapter-react";
import { PublicKey, SystemProgram, Transaction, TransactionInstruction } from "@solana/web3.js";
import { Buffer } from "buffer";
import QRCode from "qrcode";
import { useCallback, useEffect, useState } from "react";
import { Panel } from "@/components/terminal/panel";
import { useAuth } from "@/components/wallet/providers";
import * as f from "@/lib/format";
import { PRO, payUrl, type PayToken, type ProStatus } from "@/lib/pro";

const TOKEN_PROGRAM = new PublicKey("TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA");
const ATA_PROGRAM = new PublicKey("ATokenGPvbdGVxr1b2hvZbsiqW5xWH25efTNsLJA8knL");
const ata = (owner: PublicKey, mint: PublicKey) => PublicKey.findProgramAddressSync([owner.toBuffer(), TOKEN_PROGRAM.toBuffer(), mint.toBuffer()], ATA_PROGRAM)[0];

/** The same transfer a Solana Pay wallet builds: pay the recipient, with the reference as a read-only key. */
function payment(payer: PublicKey, reference: string, token: PayToken): Transaction {
  const to = new PublicKey(PRO.recipient);
  const ref = { pubkey: new PublicKey(reference), isSigner: false, isWritable: false };
  if (token === "SOL") {
    const ix = SystemProgram.transfer({ fromPubkey: payer, toPubkey: to, lamports: Math.round(PRO.sol * 1e9) });
    ix.keys.push(ref);
    return new Transaction().add(ix);
  }
  const mint = new PublicKey(PRO.usdcMint);
  const data = Buffer.alloc(10);
  data.writeUInt8(12, 0); // TransferChecked
  data.writeBigUInt64LE(BigInt(Math.round(PRO.usdc * 1e6)), 1);
  data.writeUInt8(6, 9); // USDC decimals
  return new Transaction().add(
    new TransactionInstruction({
      programId: TOKEN_PROGRAM,
      keys: [
        { pubkey: ata(payer, mint), isSigner: false, isWritable: true },
        { pubkey: mint, isSigner: false, isWritable: false },
        { pubkey: ata(to, mint), isSigner: false, isWritable: true },
        { pubkey: payer, isSigner: true, isWritable: false },
        ref,
      ],
      data,
    }),
  );
}

const btn = "flex h-10 items-center justify-center px-5 text-[12px] font-semibold tracking-wider disabled:opacity-40";
const SETS = [
  { set: "wallets", label: "Wallets and stake accounts", note: "every attributed address, its fund, balance, validator" },
  { set: "flows", label: "Flows", note: "every fund transaction with full counterparty address" },
  { set: "mnav", label: "mNAV table", note: "BTC, ETH, SOL and AVAX treasury companies with holdings and cost" },
];

export function ProView() {
  const { session, busy, signIn, setPickerOpen } = useAuth();
  const { publicKey, sendTransaction } = useWallet();
  const { connection } = useConnection();
  const [status, setStatus] = useState<ProStatus | null>(null);
  const [token, setToken] = useState<PayToken>("USDC");
  const [qr, setQr] = useState<string | null>(null);
  const [state, setState] = useState<{ kind: "idle" | "paying" | "waiting" | "error"; text?: string; sig?: string }>({ kind: "idle" });

  const load = useCallback(async () => {
    if (!session) return setStatus(null);
    const r = await fetch("/api/pro");
    if (r.ok) setStatus(await r.json());
  }, [session]);
  useEffect(() => {
    void load();
  }, [load]);

  // after a payment, check Solana every 3 seconds for up to two minutes
  useEffect(() => {
    if (state.kind !== "waiting") return;
    let n = 0;
    const before = status?.payments.length ?? 0;
    const id = setInterval(async () => {
      const r = await fetch("/api/pro?fresh=1");
      const s: ProStatus | null = r.ok ? await r.json() : null;
      if (s && s.payments.length > before) {
        setStatus(s);
        setState({ kind: "idle" });
        setQr(null);
      } else if (++n > 40) setState({ kind: "error", text: "Payment not seen yet. It can take a minute: reload this page later." });
    }, 3000);
    return () => clearInterval(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state.kind]);

  const pay = async () => {
    if (!publicKey || !status) return;
    setState({ kind: "paying" });
    try {
      const sig = await sendTransaction(payment(publicKey, status.reference, token), connection);
      setState({ kind: "waiting", sig });
    } catch (e) {
      const m = (e as Error).message || "Payment cancelled";
      setState({ kind: "error", text: /insufficient|0x1\b|no record|AccountNotFound/i.test(m) ? `Not enough ${token} in this wallet.` : m });
    }
  };

  const showQr = async () => {
    if (!status) return;
    setQr(await QRCode.toDataURL(payUrl(status.reference, token), { margin: 1, width: 220, color: { dark: "#07080a", light: "#f4f1ea" } }));
    setState({ kind: "waiting" });
  };

  const price = token === "USDC" ? `${PRO.usdc} USDC` : `${PRO.sol} SOL`;
  const until = status?.until ? new Date(status.until).toISOString().slice(0, 10) : null;

  return (
    <div className="grid grid-cols-1 gap-3 xl:grid-cols-12">
      <Panel code="PRO" title="Pro pass" meta="Paid on Solana, checked on Solana" className="xl:col-span-5" i={0}>
        <div className="space-y-4 p-4">
          <div className="flex items-baseline gap-3">
            <span className="text-[34px] leading-none tabular-nums text-accent">{PRO.usdc} USDC</span>
            <span className="text-muted-foreground">or {PRO.sol} SOL, {PRO.days} days</span>
          </div>
          <p className="font-sans text-[13px] text-muted-foreground">
            Pages stay free and every address stays public. Pro adds bulk downloads. No account, no card: your wallet is your login and your receipt.
          </p>

          {!session ? (
            <button type="button" onClick={() => void signIn()} disabled={busy} className={`${btn} w-full bg-accent text-accent-foreground hover:brightness-110`}>
              {busy ? "CHECK YOUR WALLET" : publicKey ? "SIGN IN TO CONTINUE" : "CONNECT WALLET"}
            </button>
          ) : !status ? (
            <p className="text-muted-foreground">Reading Solana...</p>
          ) : (
            <>
              {status.active && (
                <p className="border border-positive/40 bg-verified-bg px-3 py-2 text-positive">PRO ACTIVE until {until}. Paying again adds {PRO.days} days.</p>
              )}
              <div className="flex gap-1.5">
                {(["USDC", "SOL"] as const).map((t) => (
                  <button
                    key={t}
                    type="button"
                    onClick={() => {
                      setToken(t);
                      setQr(null);
                    }}
                    className={`h-7 flex-1 border text-[11px] font-semibold tracking-wider ${token === t ? "border-accent bg-accent-soft text-accent" : "border-border-strong text-muted-foreground hover:text-foreground"}`}
                  >
                    {t}
                  </button>
                ))}
              </div>
              <div className="grid grid-cols-2 gap-2">
                <button type="button" onClick={() => (publicKey ? void pay() : setPickerOpen(true))} disabled={state.kind === "paying"} className={`${btn} bg-accent text-accent-foreground hover:brightness-110`}>
                  {state.kind === "paying" ? "APPROVE IN WALLET" : publicKey ? `PAY ${price}` : "CONNECT TO PAY"}
                </button>
                <button type="button" onClick={() => void showQr()} className={`${btn} border border-border-strong hover:border-accent hover:text-accent`}>
                  PAY FROM PHONE
                </button>
              </div>
              {qr && (
                <div className="flex items-center gap-4 border border-border p-3">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={qr} alt={`Solana Pay QR code for ${price}`} width={150} height={150} />
                  <p className="font-sans text-[12px] text-muted-foreground">Scan with Phantom, Solflare or any Solana Pay wallet. Pro goes to the wallet signed in here, whichever wallet pays.</p>
                </div>
              )}
              {state.kind === "waiting" && (
                <p className="flex items-center gap-2 text-accent">
                  <span className="live-dot inline-block size-1.5 rounded-full bg-accent" /> Waiting for the payment on Solana...
                </p>
              )}
              {state.kind === "error" && <p className="text-negative">{state.text}</p>}
            </>
          )}
        </div>
      </Panel>

      <Panel code="DATA" title="Downloads" meta={status?.active ? "Pro" : "Pro only"} className="xl:col-span-7" i={1}>
        <ul>
          {SETS.map((s) => (
            <li key={s.set} className="flex flex-wrap items-center gap-x-4 gap-y-1 border-t border-border px-4 py-3 first:border-t-0">
              <div className="min-w-0 flex-1">
                <p className="font-semibold">{s.label}</p>
                <p className="font-sans text-[12px] text-muted-foreground">{s.note}</p>
              </div>
              {(["csv", "json"] as const).map((fmt) =>
                status?.active ? (
                  <a key={fmt} href={`/api/pro/export?set=${s.set}&format=${fmt}`} className="h-7 border border-border-strong px-3 text-[11px] leading-7 tracking-wider hover:border-accent hover:text-accent">
                    {fmt.toUpperCase()}
                  </a>
                ) : (
                  <span key={fmt} className="h-7 border border-border px-3 text-[11px] leading-7 tracking-wider text-dim">
                    {fmt.toUpperCase()}
                  </span>
                ),
              )}
            </li>
          ))}
        </ul>
      </Panel>

      <Panel code="RCPT" title="Receipts" meta={status ? `Reference ${f.shortAddress(status.reference)}` : undefined} className="xl:col-span-12" i={2}>
        {status?.payments.length ? (
          <table className="w-full text-[12px]">
            <tbody>
              {status.payments.map((p) => (
                <tr key={p.sig} className="border-t border-border first:border-t-0">
                  <td className="px-4 py-1.5 text-muted-foreground tabular-nums">{new Date(p.time).toISOString().slice(0, 16).replace("T", " ")} UTC</td>
                  <td className="px-4 py-1.5 tabular-nums">
                    {p.amount.toLocaleString("en-US", { maximumFractionDigits: 4 })} {p.token}
                  </td>
                  <td className="px-4 py-1.5 text-muted-foreground">from {p.payer ? f.shortAddress(p.payer) : "--"}</td>
                  <td className="px-4 py-1.5 text-right">
                    <a href={`https://solscan.io/tx/${p.sig}`} target="_blank" rel="noopener noreferrer" className="text-link hover:underline">
                      Solscan
                    </a>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : (
          <p className="px-4 py-3 font-sans text-[12px] text-muted-foreground">
            No payments yet. Each payment carries your wallet&apos;s own reference key, so anyone can check it on Solana.
          </p>
        )}
      </Panel>
    </div>
  );
}
