import { Credit } from "@/components/cg";
import { ExtLink, solscan } from "@/components/ui";
import type { WalletReading } from "@/lib/data";
import * as f from "@/lib/format";

type Reading = { address: string; rpc: number; cg: number | null; rpc_at: string; cg_at: string | null; used?: "coingecko" | "rpc" };

const apart = (a: string, b: string) => {
  const m = Math.round(Math.abs(Date.parse(a) - Date.parse(b)) / 60_000);
  return m < 90 ? `${m} min apart` : `${Math.round(m / 60)} h apart`;
};
const utc = (t: string | null) => (t ? `${t.slice(0, 16).replace("T", " ")} UTC` : "");

/** Which reading a wallet's SOL comes from, with both readings and their times on hover. */
export function ReadingTag({ r }: { r: WalletReading }) {
  const both = `Coingecko ${r.coingecko_sol === null ? "no reading" : `${f.sol(r.coingecko_sol, "detailed")} SOL, ${utc(r.coingecko_at)}`}; Solana RPC ${f.sol(r.rpc_sol, "detailed")} SOL, ${utc(r.rpc_at)}`;
  return (
    <span className="text-[12px] text-dim" title={r.reason ? `${both}. RPC counts: ${r.reason}.` : both}>
      {r.source === "coingecko" ? "Coingecko" : "RPC"}
    </span>
  );
}

/** A holder's wallets and stake accounts: Coingecko's wallet balances API is the reading, Solana RPC the check. */
export function ReadTwice({ readings, within, stake }: { readings: Reading[]; within: number; stake: { source?: "coingecko" | "rpc" }[] }) {
  if (!readings.length) return null;
  const read = readings.filter((r) => r.cg !== null);
  const differ = read.filter((r) => Math.abs(r.cg! - r.rpc) >= within);
  const missing = readings.length - read.length;
  const agree = read.length - differ.length;
  const all = read.length === 1 ? "its wallet" : `all ${read.length} wallets`;
  const stakeCg = stake.filter((s) => s.source === "coingecko").length;
  return (
    <div className="border-b border-border px-4 py-2 text-[12px]">
      {read.length ? (
        <p>
          <span className="text-muted-foreground">Coingecko reading, checked by Solana RPC: </span>
          {differ.length ? `agree on ${agree} of ${f.count(read.length, "wallet")}` : `agree on ${all}`}
          {missing ? `; no Coingecko reading for ${missing}, so RPC counts there` : ""}.
        </p>
      ) : (
        <p className="text-muted-foreground">Coingecko reading not available: Solana RPC counts for every wallet.</p>
      )}
      {differ.map((r) => (
        <p key={r.address} className="text-muted-foreground">
          <ExtLink href={solscan(r.address)} className="font-mono">
            {f.shortAddress(r.address)}
          </ExtLink>
          : Coingecko <span className="tabular-nums">{f.sol(r.cg, "detailed")}</span> SOL, RPC <span className="tabular-nums">{f.sol(r.rpc, "detailed")}</span> SOL, read{" "}
          {apart(r.rpc_at, r.cg_at!)}; RPC counts.
        </p>
      ))}
      {stake.length ? (
        <p className="text-muted-foreground">
          Solana RPC finds its {f.count(stake.length, "stake account")}.{" "}
          {stakeCg ? `Coingecko reads the SOL in ${stakeCg < stake.length ? `${f.num(stakeCg)} of them` : stake.length === 1 ? "it" : "all of them"}, and RPC agrees.` : "It reads the SOL in them too."}
        </p>
      ) : null}
      {read.length ? <Credit kind="gt" className="pt-1" /> : null}
    </div>
  );
}
