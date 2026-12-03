import { NextResponse } from "next/server";
import { rpc } from "@/lib/server/rpc";
import { sessionAddress } from "@/lib/server/session";

export const dynamic = "force-dynamic";

const STAKE_PROGRAM = "Stake11111111111111111111111111111111111111";
const U64_MAX = "18446744073709551615";
const cache = new Map<string, { at: number; data: unknown }>();

type Parsed = {
  pubkey: string;
  account: {
    lamports: number;
    data: { parsed?: { type: string; info: { stake?: { delegation: { voter: string; stake: string; deactivationEpoch: string } } } } };
  };
};

/** SOL balance and stake accounts of the signed-in wallet (withdraw authority), for the profile page. */
export async function GET() {
  const address = await sessionAddress();
  if (!address) return NextResponse.json({ error: "Sign in first" }, { status: 401 });

  const hit = cache.get(address);
  if (hit && Date.now() - hit.at < 5 * 60_000) return NextResponse.json(hit.data);

  const [balance, accounts] = await Promise.all([
    rpc<{ value: number }>("getBalance", [address, { commitment: "confirmed" }]),
    rpc<Parsed[]>("getProgramAccounts", [
      STAKE_PROGRAM,
      { encoding: "jsonParsed", commitment: "confirmed", filters: [{ dataSize: 200 }, { memcmp: { offset: 44, bytes: address } }] },
    ]),
  ]);

  const stake = accounts.map((a) => {
    const del = a.account.data.parsed?.info.stake?.delegation;
    const status = !del ? "undelegated" : del.deactivationEpoch === U64_MAX ? "active" : "deactivated";
    return { address: a.pubkey, sol: a.account.lamports / 1e9, voter: del?.voter ?? null, status };
  });
  const data = { address, sol: balance.value / 1e9, stake };
  cache.set(address, { at: Date.now(), data });
  return NextResponse.json(data);
}
