/**
 * AVAX on Avalanche's P-Chain, where holders stake: a P-Chain address (avax1...) counts its staked and unstaked AVAX
 * from Avalanche's Glacier data API; a validator (NodeID-...) counts the stake it was added with, from the P-Chain API.
 * Both APIs are public and answer browsers too, so the daily read and VERIFY LIVE share this code.
 */
const GLACIER = "https://glacier-api.avax.network/v1/networks/mainnet/blockchains/p-chain/balances";
const P_API = "https://api.avax.network/ext/bc/P";
const NAVAX = 1e9;

export const isPChain = (id: string) => id.startsWith("avax1") || id.startsWith("NodeID-");

type Amounts = { amount: string }[] | undefined;
const sum = (list: Amounts) => (list ?? []).reduce((s, x) => s + Number(x.amount) / NAVAX, 0);

async function address(a: string): Promise<number> {
  const res = await fetch(`${GLACIER}?addresses=${a}`);
  if (!res.ok) throw new Error(`P-Chain balance for ${a}: HTTP ${res.status}`);
  const b = ((await res.json()) as { balances?: Record<string, Amounts> }).balances ?? {};
  return ["unlockedUnstaked", "unlockedStaked", "lockedStaked", "lockedStakeable", "lockedPlatform", "pendingStaked"].reduce((s, k) => s + sum(b[k]), 0);
}

async function validators(nodeIDs: string[]): Promise<Map<string, number>> {
  const res = await fetch(P_API, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "platform.getCurrentValidators", params: { nodeIDs } }),
  });
  const j = (await res.json()) as { result?: { validators: { nodeID: string; weight?: string; stakeAmount?: string }[] }; error?: { message: string } };
  if (!j.result) throw new Error(`P-Chain validators: ${j.error?.message ?? `HTTP ${res.status}`}`);
  return new Map(j.result.validators.map((v) => [v.nodeID, Number(v.weight ?? v.stakeAmount ?? 0) / NAVAX]));
}

/** AVAX for each P-Chain address or validator, in the order given. A validator that is no longer active reads 0. */
export async function readPChain(ids: string[]): Promise<number[]> {
  const nodes = ids.filter((id) => id.startsWith("NodeID-"));
  const stakes = nodes.length ? await validators(nodes) : new Map<string, number>();
  const out: number[] = [];
  for (const id of ids) out.push(id.startsWith("NodeID-") ? (stakes.get(id) ?? 0) : await address(id));
  return out;
}
