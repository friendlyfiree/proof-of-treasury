import "server-only";
import { PRO, proReference, type ProPayment, type ProStatus } from "@/lib/pro";
import { rpc } from "./rpc";

type Sig = { signature: string; blockTime: number | null; err: unknown };
type TokenBalance = { owner?: string; mint: string; uiTokenAmount: { uiAmountString: string } };
type Tx = {
  blockTime: number | null;
  meta: { err: unknown; preBalances: number[]; postBalances: number[]; preTokenBalances?: TokenBalance[]; postTokenBalances?: TokenBalance[] } | null;
  transaction: { message: { accountKeys: { pubkey: string; signer: boolean }[] } };
};

const cache = new Map<string, { at: number; status: ProStatus }>();
const txCache = new Map<string, Omit<ProPayment, "sig"> | null>();

/** What a transaction paid the recipient, if it paid at least the price. */
function payment(tx: Tx): Omit<ProPayment, "sig"> | null {
  if (!tx.meta || tx.meta.err || !tx.blockTime) return null;
  const keys = tx.transaction.message.accountKeys;
  const payer = keys.find((k) => k.signer)?.pubkey ?? null;
  const time = tx.blockTime * 1000;

  const i = keys.findIndex((k) => k.pubkey === PRO.recipient);
  if (i >= 0) {
    const sol = (tx.meta.postBalances[i] - tx.meta.preBalances[i]) / 1e9;
    if (sol >= PRO.sol - 1e-9) return { time, token: "SOL", amount: sol, payer };
  }
  const usdc = (list?: TokenBalance[]) =>
    Number(list?.find((b) => b.owner === PRO.recipient && b.mint === PRO.usdcMint)?.uiTokenAmount.uiAmountString ?? 0);
  const paid = usdc(tx.meta.postTokenBalances) - usdc(tx.meta.preTokenBalances);
  if (paid >= PRO.usdc - 1e-9) return { time, token: "USDC", amount: paid, payer };
  return null;
}

/** Pro status of a wallet, read from Solana: every valid payment adds PRO.days. */
export async function proStatus(address: string, fresh = false): Promise<ProStatus> {
  const hit = cache.get(address);
  if (hit && !fresh && Date.now() - hit.at < 60_000) return hit.status;

  const reference = await proReference(address);
  const sigs = await rpc<Sig[]>("getSignaturesForAddress", [reference, { limit: 25, commitment: "confirmed" }]);
  const payments: ProPayment[] = [];
  for (const s of sigs.filter((s) => !s.err)) {
    if (!txCache.has(s.signature)) {
      const tx = await rpc<Tx | null>("getTransaction", [s.signature, { encoding: "jsonParsed", maxSupportedTransactionVersion: 0, commitment: "confirmed" }]);
      if (!tx) continue; // not visible yet, try again on the next check
      txCache.set(s.signature, payment(tx));
    }
    const p = txCache.get(s.signature);
    if (p) payments.push({ sig: s.signature, ...p });
  }

  payments.sort((a, b) => a.time - b.time);
  let until = 0;
  for (const p of payments) until = Math.max(until, p.time) + PRO.days * 86_400_000;
  const status: ProStatus = { address, reference, active: until > Date.now(), until: until || null, payments: payments.reverse() };
  cache.set(address, { at: Date.now(), status });
  return status;
}
