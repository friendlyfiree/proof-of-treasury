import type { Metadata } from "next";
import Link from "next/link";
import { ChainHoldings } from "@/components/chain/chain-holdings";
import { Logo } from "@/components/logo";
import { Panel } from "@/components/terminal/panel";
import { CoverageBadge, CoverageBar, ExtLink, TERMS, Term } from "@/components/ui";
import { type Row, insights, rows } from "@/lib/data";
import { validatorLabel } from "@/lib/feed-data";
import * as f from "@/lib/format";
import { etfReceipt } from "@/lib/home";
import { rowLogo } from "@/lib/logos";

const th = "h-9 px-3 text-left text-xs font-medium text-muted-foreground whitespace-nowrap";
const thNum = `${th} text-right`;
const td = "px-3 py-2 align-middle whitespace-nowrap";
const tdNum = `${td} text-right tabular-nums`;
const tr = "border-b border-border transition-colors duration-150 hover:bg-muted/50";

function AsOf({ r }: { r: Row }) {
  if (!r.disclosed) return <span className="text-dim">--</span>;
  const d = f.dayShort(r.disclosed.as_of);
  return r.disclosed.source_url ? <ExtLink href={r.disclosed.source_url}>{d}</ExtLink> : <>{d}</>;
}

/** "BSOL, GSOL and NCIQ" */
const and = (xs: string[]) => (xs.length < 2 ? xs.join("") : `${xs.slice(0, -1).join(", ")} and ${xs.at(-1)}`);

export const metadata: Metadata = {
  title: "ETFs",
  description: "Every SOL ETF and ETP: the SOL its issuer reports next to the SOL in its wallets and stake accounts on Solana, with every address.",
};

export default function Etfs() {
  const etfs = rows()
    .filter((r) => r.kind === "etf")
    .sort((a, b) => (b.disclosed?.sol ?? b.onchain_sol ?? 0) - (a.disclosed?.sol ?? a.onchain_sol ?? 0));
  const receipt = etfReceipt();
  const ins = insights();
  const custody = [...ins.custody].sort((a, b) => b.onchain_sol - a.onchain_sol).slice(0, 8);
  const vals = [...ins.validators].sort((a, b) => b.tracked_sol - a.tracked_sol).slice(0, 8);
  const open = receipt.lines.filter((l) => (l.coverage ?? 0) < 0.98).map((l) => l.ticker);

  return (
    <div className="space-y-14 pb-8">
      <header className="max-w-4xl pt-2 lg:pt-6">
        <h1 className="font-serif text-[30px] leading-[1.1] font-medium text-balance sm:text-[2.5rem]">What each SOL fund reports, and what sits at its addresses on Solana.</h1>
        <p className="mt-5 max-w-3xl text-base leading-relaxed text-muted-foreground">
          <span className="text-foreground" data-num="verified">
            {receipt.verified} of {receipt.lines.length} funds
          </span>{" "}
          hold 98% or more of the SOL their issuer reports, at addresses we attributed. Issuers report {f.sol(receipt.reported)} SOL in all; we find {f.sol(receipt.found)} SOL,
          read at slot {receipt.slot?.toLocaleString("en-US") ?? "--"}.
          {open.length ? ` The difference sits with ${and(open)}, not yet attributed in full.` : ""}
        </p>
      </header>

      <section aria-labelledby="etf-h" id="etf" className="scroll-mt-20">
        <div className="flex items-baseline justify-between gap-4 pb-2">
          <h2 id="etf-h" className="text-base font-semibold">
            SOL ETFs and <Term note={TERMS.etp}>ETPs</Term>
          </h2>
          <p className="hidden text-xs text-muted-foreground sm:block">Issuer figure against fund wallets and stake accounts</p>
        </div>

        {/* cards on small screens */}
        <ul className="rule divide-y divide-border border-b border-border md:hidden">
          {etfs.map((r) => (
            <li key={r.id}>
              <Link href={`/entity/${r.id}`} className="block py-3">
                <span className="flex items-center justify-between gap-3">
                  <span className="flex min-w-0 items-center gap-2">
                    <Logo src={rowLogo(r)} name={r.name} size={16} />
                    <span className="font-semibold">{r.ticker}</span>
                    <span className="truncate text-muted-foreground">{r.issuer}</span>
                  </span>
                  <CoverageBadge coverage={r.coverage} />
                </span>
                <span className="mt-1 block text-xs text-muted-foreground tabular-nums">
                  {r.onchain_sol === null ? "No addresses attributed yet" : `Found ${f.solInt(r.onchain_sol)} of ${f.solInt(r.disclosed?.sol)} SOL, ${f.pct(r.coverage)}`}
                </span>
              </Link>
            </li>
          ))}
        </ul>

        <div className="rule hidden overflow-x-auto md:block">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-border">
                <th className={th}>Fund</th>
                <th className={thNum}>Reported, SOL</th>
                <th className={th}>As of</th>
                <th className={thNum}>Found on Solana</th>
                <th className={thNum}>
                  <Term note={TERMS.coverage}>Coverage</Term>
                </th>
                <th className={thNum}>
                  <Term note={TERMS.staked}>Staked</Term>
                </th>
                <th className={th}>Status</th>
              </tr>
            </thead>
            <tbody>
              {etfs.map((r) => (
                <tr key={r.id} className={tr}>
                  <td className={td}>
                    <Link href={`/entity/${r.id}`} className="group flex items-center gap-2.5">
                      <Logo src={rowLogo(r)} name={r.name} size={16} />
                      <span className="w-16 shrink-0 font-semibold group-hover:underline">{r.ticker ?? "--"}</span>
                      <span className="max-w-[190px] truncate text-muted-foreground xl:max-w-[300px]" title={r.name}>
                        {r.name}
                      </span>
                    </Link>
                  </td>
                  <td className={tdNum}>{r.disclosed ? f.solInt(r.disclosed.sol) : <span className="text-dim">not sourced</span>}</td>
                  <td className={`${td} text-muted-foreground`}>
                    <AsOf r={r} />
                  </td>
                  <td className={tdNum}>{r.onchain_sol === null ? <span className="text-dim">no addresses yet</span> : f.solInt(r.onchain_sol)}</td>
                  <td className={tdNum} data-num={`cov:${r.id}`}>
                    <CoverageBar coverage={r.coverage} />
                  </td>
                  <td className={tdNum}>{f.pct(r.staked_share, { decimals: 0 })}</td>
                  <td className={td}>
                    <CoverageBadge coverage={r.coverage} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="mt-3 max-w-3xl text-xs text-muted-foreground">
          Reported: the SOL the issuer publishes for the fund, from its own page, on the date shown. Found: the SOL at the wallets and stake accounts attributed to the fund. A
          fund below 98% is not a finding about the fund: the rest is not yet attributed.
        </p>
      </section>

      <div className="grid gap-14 lg:grid-cols-2 lg:gap-10">
        <Panel title="Who controls the keys" meta="Withdraw authorities per fund">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-border">
                  <th className={th}>Fund</th>
                  <th className={thNum}>
                    <Term note={TERMS.keys}>Keys</Term>
                  </th>
                  <th className={thNum}>
                    <Term note={TERMS.topKey} align="right">
                      Largest key
                    </Term>
                  </th>
                  <th className={thNum}>Validators</th>
                </tr>
              </thead>
              <tbody>
                {custody.map((c) => (
                  <tr key={c.id} className={tr}>
                    <td className={td}>
                      <Link href={`/entity/${c.id}`} className="group flex items-baseline gap-2.5">
                        <span className="w-16 font-semibold group-hover:underline">{c.ticker ?? c.name}</span>
                        <span className="hidden max-w-[180px] truncate text-muted-foreground sm:inline">{f.shortName(c.name, "etf")}</span>
                      </Link>
                    </td>
                    <td className={tdNum}>{c.controlling_keys}</td>
                    <td className={tdNum}>{f.pct(c.largest_key_share, { decimals: 0 })}</td>
                    <td className={tdNum}>{c.validator_count}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Panel>
        <Panel title="Where the funds stake" meta={<Link href="/staking" className="hover:text-foreground">All validators</Link>}>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-border">
                  <th className={th}>Validator</th>
                  <th className={thNum}>Fund SOL</th>
                  <th className={thNum}>
                    <Term note={TERMS.ofStake} align="right">
                      Of its stake
                    </Term>
                  </th>
                </tr>
              </thead>
              <tbody>
                {vals.map((v) => (
                  <tr key={v.vote} className={tr}>
                    <td className="px-3 py-2 align-middle" title={v.vote}>
                      {validatorLabel(v)}
                    </td>
                    <td className={tdNum}>{f.solInt(v.tracked_sol)}</td>
                    <td className={tdNum}>{f.pct(v.tracked_share, { decimals: 0 })}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Panel>
      </div>

      <ChainHoldings kind="etf" />
    </div>
  );
}
