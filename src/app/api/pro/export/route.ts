import { NextResponse } from "next/server";
import { mnavData, onchainEntity, read, rows } from "@/lib/data";
import { proStatus } from "@/lib/server/pro";
import { sessionAddress } from "@/lib/server/session";

export const dynamic = "force-dynamic";

type Rec = Record<string, string | number | null>;

function wallets(): Rec[] {
  const out: Rec[] = [];
  for (const r of rows()) {
    if (!r.registry_id) continue;
    const e = onchainEntity(r.registry_id);
    if (!e) continue;
    for (const w of e.wallets) out.push({ fund: r.ticker, fund_name: r.name, address: w.address, kind: w.kind, sol: w.sol, withdrawer: null, validator_vote: null, status: null });
    for (const s of e.stake_accounts)
      out.push({ fund: r.ticker, fund_name: r.name, address: s.address, kind: "stake_account", sol: s.sol, withdrawer: s.withdrawer, validator_vote: s.voter, status: s.status });
  }
  return out;
}

function flows(): Rec[] {
  const file = read<{ events: { sig: string; time: number; fund: string; type: string; sol: number; counterparty?: string; validator?: string }[] }>("onchain/flows.json");
  return (file?.events ?? []).map((e) => ({
    time: new Date(e.time).toISOString(),
    fund: e.fund,
    type: e.type,
    sol: e.sol,
    counterparty: e.counterparty ?? null,
    validator_vote: e.validator ?? null,
    signature: e.sig,
  }));
}

function mnav(): Rec[] {
  return (mnavData()?.companies ?? []).flatMap((c) =>
    c.holdings.map((h) => ({ company: c.name, symbol: c.symbol, country: c.country, m_nav: c.m_nav, coin: h.coin, amount: h.amount, cost_usd: h.cost_usd, value_usd: h.value_usd })),
  );
}

const SETS: Record<string, () => Rec[]> = { wallets, flows, mnav };

function csv(list: Rec[]): string {
  if (!list.length) return "";
  const cols = Object.keys(list[0]);
  const cell = (v: unknown) => (v === null || v === undefined ? "" : /[",\n]/.test(String(v)) ? `"${String(v).replace(/"/g, '""')}"` : String(v));
  return [cols.join(","), ...list.map((r) => cols.map((c) => cell(r[c])).join(","))].join("\n");
}

/** Bulk downloads for Pro wallets: every attributed wallet and stake account, every flow, the mNAV table. */
export async function GET(req: Request) {
  const address = await sessionAddress();
  if (!address) return NextResponse.json({ error: "Sign in first" }, { status: 401 });
  const status = await proStatus(address);
  if (!status.active) return NextResponse.json({ error: "Pro pass needed" }, { status: 402 });

  const q = new URL(req.url).searchParams;
  const set = q.get("set") ?? "";
  if (!SETS[set]) return NextResponse.json({ error: `Unknown set, use ${Object.keys(SETS).join(", ")}` }, { status: 400 });
  const list = SETS[set]();
  const day = new Date().toISOString().slice(0, 10);
  const json = q.get("format") === "json";
  return new NextResponse(json ? JSON.stringify(list, null, 1) : csv(list), {
    headers: {
      "content-type": json ? "application/json" : "text/csv; charset=utf-8",
      "content-disposition": `attachment; filename="proof-of-treasury-${set}-${day}.${json ? "json" : "csv"}"`,
    },
  });
}
