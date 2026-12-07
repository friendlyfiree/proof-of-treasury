import { Credit } from "@/components/cg";
import { ExtLink, solscan } from "@/components/ui";
import * as f from "@/lib/format";

type Reading = { address: string; rpc: number; cg: number | null; rpc_at: string; cg_at: string | null };

const apart = (a: string, b: string) => {
  const m = Math.round(Math.abs(Date.parse(a) - Date.parse(b)) / 60_000);
  return m < 90 ? `${m} min apart` : `${Math.round(m / 60)} h apart`;
};

/** A holder's wallets read twice: our Solana RPC reading and Coingecko's wallet balances API. */
export function ReadTwice({ readings, within }: { readings: Reading[]; within: number }) {
  if (!readings.length) return null;
  const read = readings.filter((r) => r.cg !== null);
  const differ = read.filter((r) => Math.abs(r.cg! - r.rpc) >= within);
  const missing = readings.length - read.length;
  const agree = read.length - differ.length;
  return (
    <div className="border-b border-border px-4 py-2 text-[12px]">
      {read.length ? (
        <p>
          <span className="text-muted-foreground">Read twice: </span>
          Solana RPC and Coingecko agree on {differ.length ? `${agree} of ${read.length} wallets` : read.length === 1 ? "its wallet" : `all ${read.length} wallets`}
          {missing ? `, second reading not available for ${missing}` : ""}.
        </p>
      ) : (
        <p className="text-muted-foreground">Read twice: second reading not available.</p>
      )}
      {differ.map((r) => (
        <p key={r.address} className="text-muted-foreground">
          <ExtLink href={solscan(r.address)} className="font-mono">
            {f.shortAddress(r.address)}
          </ExtLink>
          : RPC <span className="tabular-nums">{f.sol(r.rpc, "detailed")}</span> SOL, Coingecko <span className="tabular-nums">{f.sol(r.cg, "detailed")}</span> SOL, read{" "}
          {apart(r.rpc_at, r.cg_at!)}.
        </p>
      ))}
      <p className="text-dim">
        Stake accounts are not wallet balances, so only Solana RPC reads them.
      </p>
      {read.length ? <Credit kind="gt" className="pt-1" /> : null}
    </div>
  );
}
