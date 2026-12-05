// One Solana transaction reduced to the SOL flows of the funds whose keys it touches.
// Shared by pipeline/fetch-flows.ts (every fund, daily) and /api/live (the most active funds, every few seconds).
//
// For each fund, the SOL balance changes of its own accounts are summed: registry addresses, known stake
// accounts and their withdraw authorities, plus stake accounts created or split in the same transaction for
// one of those authorities. Net in = IN, net out = OUT; moves inside the fund cancel out. Stake delegations
// and deactivations are kept as STAKE and UNSTAKE.

const LAMPORTS = 1_000_000_000;
const STAKE_PROGRAM = "Stake11111111111111111111111111111111111111";

export type SolIx = { programId: string; program?: string; parsed?: { type: string; info: Record<string, any> } };
export type SolTx = {
  blockTime: number | null;
  meta: { err: unknown; preBalances: number[]; postBalances: number[]; innerInstructions?: { instructions: SolIx[] }[] } | null;
  transaction: { message: { accountKeys: { pubkey: string }[]; instructions: SolIx[] } };
};
export type FlowEvent = {
  sig: string;
  time: number;
  fund: string;
  type: "IN" | "OUT" | "STAKE" | "UNSTAKE";
  sol: number;
  counterparty?: string;
  counterparty_fund?: string;
  validator?: string;
};

/** keysOf: every key each fund controls; owner: which fund owns each key. */
export function solEvents(sig: string, tx: SolTx, keysOf: Map<string, Set<string>>, owner: Map<string, string>, minSol = 1): FlowEvent[] {
  if (!tx.meta || tx.meta.err || !tx.blockTime) return [];
  const keys = tx.transaction.message.accountKeys.map((k) => k.pubkey);
  const delta = keys.map((_, i) => (tx.meta!.postBalances[i] - tx.meta!.preBalances[i]) / LAMPORTS);
  const post = (k: string) => tx.meta!.postBalances[keys.indexOf(k)] / LAMPORTS;
  const ixs = [...tx.transaction.message.instructions, ...(tx.meta.innerInstructions ?? []).flatMap((i) => i.instructions)].filter(
    (i) => i.programId === STAKE_PROGRAM && i.parsed,
  );
  const out: FlowEvent[] = [];

  for (const [fund, all] of keysOf) {
    const mine = new Set([...all].filter((k) => keys.includes(k)));
    if (!mine.size) continue;
    // stake accounts born in this transaction for one of the fund's authorities
    for (const i of ixs) {
      const { type, info } = i.parsed!;
      const withdrawer = info.authorized?.withdrawer ?? info.withdrawer;
      if ((type === "initialize" || type === "initializeChecked") && withdrawer && all.has(withdrawer)) mine.add(info.stakeAccount);
      if (type === "split" && mine.has(info.stakeAccount)) mine.add(info.newSplitAccount);
      // a stake account the fund's own authority withdraws from, or merges into one of its accounts, is the fund's
      // even when it is closed before the daily key list is read
      if (type === "withdraw" && all.has(info.withdrawAuthority)) mine.add(info.stakeAccount);
      if (type === "merge" && (mine.has(info.destination) || mine.has(info.source) || all.has(info.stakeAuthority))) mine.add(info.source).add(info.destination);
    }
    const time = tx.blockTime * 1000;
    const net = keys.reduce((a, k, i) => a + (mine.has(k) ? delta[i] : 0), 0);
    if (Math.abs(net) >= minSol) {
      // counterparty: the outside account that moved most the other way
      let best = -1;
      keys.forEach((k, i) => {
        if (mine.has(k)) return;
        if (best === -1 || (net > 0 ? delta[i] < delta[best] : delta[i] > delta[best])) best = i;
      });
      const cp = best >= 0 && Math.abs(delta[best]) >= minSol / 2 ? keys[best] : undefined;
      const cpFund = cp ? owner.get(cp) : undefined;
      out.push({ sig, time, fund, type: net > 0 ? "IN" : "OUT", sol: Math.abs(net), counterparty: cp, counterparty_fund: cpFund && cpFund !== fund ? cpFund : undefined });
    }
    for (const i of ixs) {
      const { type, info } = i.parsed!;
      if (!mine.has(info.stakeAccount)) continue;
      if (type === "delegate") out.push({ sig, time, fund, type: "STAKE", sol: post(info.stakeAccount), validator: info.voteAccount });
      if (type === "deactivate") out.push({ sig, time, fund, type: "UNSTAKE", sol: post(info.stakeAccount) });
    }
  }
  return out.filter((e) => e.sol >= minSol);
}
