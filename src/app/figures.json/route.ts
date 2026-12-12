import { NextResponse } from "next/server";
import { company, etfStaking, insights, liveFeed, mnavData, onchainMeta, read, rows, secondReading, solPrice, solShare, sources, terminalStats, underwater } from "@/lib/data";
import { LISTED_IN } from "@/lib/brands";
import { monitorRows } from "@/lib/etf-monitor";
import { flowCard } from "@/lib/flow-card";
import * as f from "@/lib/format";
import { etfMap, proofMap } from "@/lib/proof-map";
import { atLeast } from "@/lib/status";
import { ATTRIBUTION } from "@/lib/verify";

export const dynamic = "force-static";

const DAY = 86_400_000;
const at = (iso: string | null | undefined) => (iso ? `${f.day(iso)}, ${iso.slice(11, 16)} UTC` : null);

/**
 * The headline figures of this build, worked out by the same code as the pages and written in their number formats.
 * `npm run readme` fills the README's figures from it, so the README says what the data in the repository says.
 */
export function GET() {
  const all = rows();
  const map = proofMap(1.15);
  const solMap = proofMap(1.15, 0.004, true);
  const etfs = etfMap(1.15);
  const meta = onchainMeta();
  const md = mnavData();
  const price = solPrice();
  const share = solShare(solMap.amounts.solana ?? 0);
  const fc = flowCard();
  const week = fc?.total["7d"] ?? null;
  const uw = underwater();
  const staked = insights().validators;
  const stakedSol = staked.reduce((a, v) => a + v.tracked_sol, 0);
  const epoch = etfStaking();
  // the time the snapshot line under the header gives: the newest source, the once-a-day market file left out
  const times = sources().flatMap((s) => (s.at && s.key !== "market" ? [Date.parse(s.at)] : []));
  const snapshot = times.length ? new Date(Math.max(...times)).toISOString() : null;

  // the SOL funds and what they report; a figure the issuer's page will not give to a script is copied by hand
  const funds = all.filter((r) => r.kind === "etf" && r.disclosed);
  const byHand = (read<{ funds: { method: string; sol_held?: number; as_of?: string }[] }>("etf/holdings.json")?.funds ?? []).filter((x) => x.method === "manual" && x.sol_held && x.as_of).length;

  // the funds under 98% of their figure today, and for one with an old figure what its addresses held then and the SOL that left since
  const short = funds
    .filter((r) => r.coverage !== null && !atLeast(r.coverage))
    .map((r) => ({
      ticker: r.ticker,
      issuer: r.issuer,
      coverage: f.pct(r.coverage, { decimals: 0 }),
      figure_of: f.day(r.disclosed!.as_of),
      then: r.left_since ? { on: f.day(r.left_since.on), coverage: f.pct(r.left_since.coverage), left: f.num(Math.round(Math.abs(r.left_since.net))) } : null,
    }));

  // how old the newest purchase or sale on Coingecko's record is, for the companies that report SOL: half are this old or older
  const tf = read<{ fetched_at: string; total_holdings: number; companies: { entity_id: string | null }[] }>("coingecko/treasury-solana.json");
  const ref = tf ? Date.parse(tf.fetched_at) : Date.now();
  const ages = (tf?.companies ?? [])
    .map((c) => (c.entity_id ? (company(c.entity_id)?.transactions ?? []) : []).reduce((m, t) => (t.day > m ? t.day : m), ""))
    .map((d) => (d ? Math.floor((ref - Date.parse(`${d.slice(0, 10)}T00:00:00Z`)) / DAY) : Number.POSITIVE_INFINITY))
    .sort((a, b) => a - b);
  const half = ages.length ? ages[ages.length - Math.ceil(ages.length / 2)] : null;

  const withMnav = (md?.companies ?? []).filter((c) => c.m_nav !== null);
  const twice = secondReading()?.summary;
  const top3 = staked.slice(0, 3).reduce((a, v) => a + v.tracked_sol, 0);
  const unnamed = staked.filter((v) => !v.name).reduce((a, v) => a + v.tracked_sol, 0);

  return NextResponse.json({
    note: "The headline figures of the data this site was built from. The live site is rebuilt twice a day, so these move.",
    attribution: ATTRIBUTION,
    read_at: { snapshot: at(snapshot), onchain: at(meta?.fetched_at), slot: meta ? f.num(meta.slot) : null, prices: at(md?.fetched_at ?? price?.at), treasuries: at(tf?.fetched_at), flows: at(fc?.read_at) },
    problem: {
      share_with_etfs: share ? f.pct(share.withEtfs, { decimals: 2 }) : null,
      companies: tf ? f.num(tf.companies.length) : null,
      company_sol: tf ? f.sol(tf.total_holdings) : null,
      funds: f.num(funds.length),
      fund_sol: f.sol(funds.reduce((a, r) => a + r.disclosed!.sol, 0)),
      by_hand: f.num(byHand),
      half_days: half !== null && Number.isFinite(half) ? f.num(half) : null,
      as_of: tf ? f.day(tf.fetched_at) : null,
    },
    total: { usd: f.usd(map.usd), holders: f.num(map.holders), addresses: f.num(liveFeed()?.addresses ?? terminalStats().wallets) },
    etfs: { found: f.sol(etfs.found), reported: f.sol(etfs.reported), funds: f.num(etfs.holders), verified: f.num(etfs.funds.verified), checked: f.num(etfs.funds.checked), accounts: f.num(monitorRows().reduce((a, r) => a + r.n, 0)), short },
    flows: week
      ? {
          to: f.day(week.to),
          funds: f.num(fc!.funds.length),
          in: f.sol(week.in, "detailed"),
          out: f.sol(week.out, "detailed"),
          net: f.solChange(Math.round(week.net)),
          net_usd: f.usd(week.in_usd - week.out_usd),
          coingecko_seen: f.num(week.cg_seen),
          coingecko_same: f.num(week.cg_same),
          all_same: week.cg_seen > 0 && week.cg_same === week.cg_seen,
          abroad: f.num(fc!.funds.filter((x) => LISTED_IN[x.id] && LISTED_IN[x.id] !== "us").length),
          largest: [...fc!.funds]
            .sort((a, b) => Math.abs(b.w["7d"].net) - Math.abs(a.w["7d"].net))
            .slice(0, 2)
            .map((x) => ({ ticker: x.ticker, net: f.solChange(Math.round(x.w["7d"].net)) })),
        }
      : null,
    entry: uw && price ? { avg: f.usd(uw.etf.avg_entry, "detailed"), sol_now: f.usd(price.usd, "detailed"), dated_sol: f.sol(uw.etf.dated_sol), times: (uw.etf.avg_entry / price.usd).toFixed(1), paper: f.usd(uw.etf.dated_sol * (price.usd - uw.etf.avg_entry)) } : null,
    // Coingecko's on-chain balances next to Solana RPC's, address by address
    twice: twice?.read
      ? {
          wallets: f.num(twice.read),
          stake: f.num(twice.stake_read ?? 0),
          read: f.num(twice.read + (twice.stake_read ?? 0)),
          agree: f.num(twice.agree + (twice.stake_agree ?? 0)),
        }
      : null,
    mnav: { below_one: f.num(withMnav.filter((c) => c.m_nav! < 1).length), with_mnav: f.num(withMnav.length) },
    staking: stakedSol
      ? {
          sol: f.sol(stakedSol),
          validators: f.num(staked.length),
          top3: f.pct(top3 / stakedSol),
          unnamed: f.pct(unnamed / stakedSol),
          epoch: epoch ? String(epoch.epoch) : null,
          etf_earned: epoch ? f.sol(epoch.sol, "detailed") : null,
        }
      : null,
  });
}
