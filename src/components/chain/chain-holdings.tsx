import Link from "next/link";
import type { ReactNode } from "react";
import { Logo } from "@/components/logo";
import { Panel } from "@/components/terminal/panel";
import type { PanelTab } from "@/components/terminal/tabbed-panel";
import { CoverageBadge, CoverageBar, ExtLink, VerifyLink } from "@/components/ui";
import { OLD_NOTE, STATUS, TONE_CLS } from "@/lib/status";
import { type ChainRow, chainRows, read, untrackedGovernments } from "@/lib/data";
import * as f from "@/lib/format";
import { logoOf } from "@/lib/logos";
import { coinLabel } from "@/lib/mnav";
import { OTHER_CHAINS } from "@/lib/sources";

/** Addresses listed in an opened row; the holder page lists them all. */
const SHOWN = 4;

export const EXPLORER: Record<string, (a: string) => string> = {
  bitcoin: (a) => `https://mempool.space/address/${a}`,
  ethereum: (a) => `https://etherscan.io/address/${a}`,
  "worldcoin-wld": (a) => `https://etherscan.io/address/${a}`,
  "avalanche-2": (a) =>
    a.startsWith("NodeID-")
      ? `https://explorer.avax.network/validators/${a}`
      : a.startsWith("avax1")
        ? `https://explorer.avax.network/p-chain/address/${a}`
        : `https://snowtrace.io/address/${a}`,
  binancecoin: (a) => `https://bscscan.com/address/${a}`,
  hyperliquid: (a) => `https://hypurrscan.io/address/${a}`,
  rain: (a) => `https://arbiscan.io/address/${a}`,
};
export const WHERE: Record<string, string> = {
  bitcoin: "Confirmed BTC balances on Bitcoin.",
  ethereum: "ETH, stETH, wstETH and WETH on Ethereum. ETH staked on the beacon chain is not read yet.",
  "worldcoin-wld": "WLD on Ethereum, Optimism and World Chain.",
  "avalanche-2": "AVAX on the C-Chain, plus AVAX on the P-Chain at the addresses and validators the holder staked through.",
  binancecoin: "BNB on BNB Chain.",
  hyperliquid: "HYPE on Hyperliquid, spot and staked, and on HyperEVM, with kHYPE counted one for one.",
  rain: "RAIN on Arbitrum.",
  tether: "USDT on Ethereum.",
  "usd-coin": "USDC on Ethereum.",
};
type Kind = "etf" | "treasury_company" | "government";
const COPY: Record<Kind, { id: string; title: string; who: string; figure: string; none: string }> = {
  etf: { id: "chains", title: "Crypto ETFs on their own chains", who: "Fund", figure: "Issuer figure", none: "Issuer figure not sourced yet" },
  treasury_company: { id: "chains-companies", title: "Treasury companies on their own chains", who: "Company", figure: "Disclosed", none: "No disclosed figure" },
  government: { id: "chains-governments", title: "Government wallets on Bitcoin and Ethereum", who: "Government", figure: "Coingecko figure", none: "No Coingecko figure" },
};

const amt = (n: number | null | undefined) => (n === null || n === undefined ? "--" : f.sol(n));
// centered, so a row's name and its figures sit on one line whatever the logo and bar heights
const grid = "grid grid-cols-[minmax(0,1fr)_40px_72px_70px] items-center gap-x-3 sm:grid-cols-[minmax(0,1fr)_44px_88px_80px_160px_44px]";

const PLAIN = `inline-flex border px-1.5 py-px text-[12px] font-medium uppercase tracking-wider whitespace-nowrap ${TONE_CLS.none}`;

function Status({ r }: { r: ChainRow }) {
  // a holder's second coin with none of its attributed addresses holding it
  if (r.status === "not_attributed") return <span className={PLAIN} title={STATUS.not_attributed.note}>No {coinLabel(r.coin)} addresses attributed yet</span>;
  if (r.coverage === null && r.status !== "zero") return <span className={PLAIN}>{COPY[r.kind as Kind]?.none ?? STATUS.no_figure.label}</span>;
  return <CoverageBadge status={r.status} unit={coinLabel(r.coin)} oldAsOf={r.old ? r.disclosed?.as_of : null} />;
}

/** Our RPC reading next to Coingecko's on-chain wallet balances API for the same addresses. */
function CgCheck({ ours, theirs, coin }: { ours: number; theirs: number; coin: string }) {
  const same = Math.abs(theirs - ours) <= Math.max(ours, theirs) * 0.01;
  return (
    <span className={same ? "text-verified" : ""}>
      Coingecko reading: {amt(theirs)} {coin}
      {same ? ", matches our reading" : `, ${f.pct(ours ? theirs / ours : null)} of our reading`}.
    </span>
  );
}

/** One kind of holder on Bitcoin and EVM chains, a block per holder: holders by total value, then each holder's coins by value. */
function chainList(kind: Kind) {
  const { rows, btc_block } = chainRows();
  const prices = read<{ prices: Record<string, { usd: number | null }> }>("coingecko/mnav.json")?.prices ?? {};
  const usd = (r: ChainRow) => (prices[r.coin]?.usd ? r.onchain * prices[r.coin].usd! : null);
  const mine = rows.filter((r) => r.kind === kind);
  const byHolder = new Map<string, number>();
  for (const r of mine) byHolder.set(r.id, (byHolder.get(r.id) ?? 0) + (usd(r) ?? 0));
  const list = mine.sort((a, b) => byHolder.get(b.id)! - byHolder.get(a.id)! || a.id.localeCompare(b.id) || (usd(b) ?? 0) - (usd(a) ?? 0));
  const total = list.reduce((a, r) => a + (usd(r) ?? 0), 0);
  const coins = [...new Set(list.map((r) => coinLabel(r.coin)))];
  return { list, usd, btc_block, holders: byHolder.size, meta: `${f.usd(total)} in ${coins.join(", ")}${btc_block ? `, BTC block ${btc_block.toLocaleString("en-US")}` : ""}` };
}

/** The panel parts of one kind, for a panel of its own or a tab of a bigger one; null when there is no such holder. */
export function chainTab(kind: Kind, label?: ReactNode): PanelTab | null {
  const c = chainList(kind);
  if (!c.list.length) return null;
  const copy = COPY[kind];
  return {
    id: copy.id,
    code: kind === "government" ? "GOV" : "XCH",
    label: label ?? copy.title,
    title: copy.title,
    meta: c.meta,
    credit: c.list.some((r) => r.coingecko_wallets != null || r.addresses.some((a) => a.source === "coingecko")) ? ["cg", "gt"] : "cg",
    source: [...OTHER_CHAINS, kind === "etf" ? "issuer" : "cg-treasury-entity", "cg-simple-price"],
    body: <ChainBody kind={kind} />,
  };
}

/** How many holders of one kind are read on Bitcoin and EVM chains, for a tab label. */
export const chainHolders = (kind: Kind) => chainList(kind).holders;

/** ETFs, treasury companies or governments checked on Bitcoin and EVM chains: attributed addresses next to the disclosed figure. */
export function ChainHoldings({ kind, i = 0 }: { kind: Kind; i?: number }) {
  const t = chainTab(kind);
  if (!t) return null;
  return (
    <Panel id={t.id} code={t.code} title={t.title} meta={t.meta} credit={t.credit} source={t.source} i={i}>
      {t.body}
    </Panel>
  );
}

function ChainBody({ kind }: { kind: Kind }) {
  const { list, usd } = chainList(kind);
  const copy = COPY[kind];
  // governments on Coingecko whose addresses we have not traced: their figure, valued at Coingecko's price, largest first
  const prices = read<{ prices: Record<string, { usd: number | null }> }>("coingecko/mnav.json")?.prices ?? {};
  const value = (g: { coin: string; amount: number }) => (prices[g.coin]?.usd ? g.amount * prices[g.coin].usd! : null);
  const untracked = kind === "government" ? untrackedGovernments().sort((a, b) => (value(b) ?? 0) - (value(a) ?? 0)) : [];
  return (
    <>
      {/* on wide screens a long list scrolls inside the panel, under its column heads, so the page stays short */}
      <div className="lg:max-h-[440px] lg:overflow-y-auto">
        <div className={`${grid} h-7 bg-card px-3 lg:sticky lg:top-0 lg:z-[1] text-[12px] uppercase tracking-[0.12em] text-muted-foreground`}>
          <span>{copy.who}</span>
          <span>Coin</span>
          <span className="text-right">On-chain</span>
          <span className="text-right">Value</span>
          <span className="hidden text-right sm:block">{copy.figure}</span>
          <span className="hidden text-right sm:block">Addr.</span>
        </div>
        {list.map((r, n) => {
          const more = n > 0 && list[n - 1].id === r.id; // the same holder's next coin
          return (
          <details key={r.key} className={`group border-t ${more ? "border-border/40" : "border-border"}`}>
            <summary className={`${grid} cursor-pointer list-none px-3 py-1.5 text-[12px] hover:bg-muted/60 [&::-webkit-details-marker]:hidden`}>
              {more ? (
                <span className="pl-3 text-dim" aria-label={`${r.ticker ?? r.name}, ${coinLabel(r.coin)}`}>
                  &#8627;
                </span>
              ) : (
                <Link href={`/entity/${r.id}`} className="group/n flex min-h-6 min-w-0 items-center gap-2.5">
                  <Logo src={logoOf(r)} name={r.name} size={16} />
                  <span className="w-14 shrink-0 font-semibold text-accent">{r.ticker ?? "--"}</span>
                  <span className="truncate group-hover/n:underline">{r.name}</span>
                </Link>
              )}
              <span className="text-muted-foreground">{coinLabel(r.coin)}</span>
              <span className="text-right tabular-nums">{amt(r.onchain)}</span>
              <span className="text-right text-muted-foreground tabular-nums">{f.usd(usd(r))}</span>
              <span className="hidden text-right tabular-nums sm:block">
                {r.status === "not_attributed" && r.disclosed ? (
                  <span className="flex items-center justify-end gap-2" title={STATUS.not_attributed.note}>
                    {amt(r.disclosed.amount)}
                    <span className="w-[72px] text-dim">unchecked</span>
                  </span>
                ) : r.disclosed && (usd(r) ?? 0) < f.DUST_USD && (r.coverage ?? 0) < 0.01 ? (
                  <span className="flex items-center justify-end gap-2" title="The attributed addresses now hold less than $1,000 of it. Open the row for the addresses.">
                    {amt(r.disclosed.amount)}
                    <span className="w-[72px] text-dim">emptied</span>
                  </span>
                ) : r.disclosed ? (
                  <span className="flex items-center justify-end gap-2">
                    {amt(r.disclosed.amount)}
                    {r.status === "above" ? <span className="w-[72px] text-link">{f.pct(r.coverage, { decimals: 0 })}</span> : <CoverageBar coverage={r.coverage} />}
                  </span>
                ) : (
                  <span className="text-dim">{kind === "government" ? "not tracked" : "not sourced yet"}</span>
                )}
              </span>
              <span className="hidden text-right text-muted-foreground tabular-nums sm:block">
                {r.addresses.length}
                <span className="ml-1 inline-block transition-transform group-open:rotate-90">&rsaquo;</span>
              </span>
            </summary>
            <div className="border-t border-border bg-background/40 px-3 py-2">
              <div className="mb-1.5 flex flex-wrap items-center gap-2 text-[12px] text-muted-foreground">
                <Status r={r} />
                <VerifyLink id={r.id} ticker={r.ticker ?? r.name} />
                {r.coverage !== null && r.status !== "not_attributed" && <span className="tabular-nums">{f.pct(r.coverage)} of the {kind === "government" ? "Coingecko" : "disclosed"} figure found.</span>}
                {r.disclosed?.source === "issuer" && r.disclosed.source_url ? (
                  <ExtLink href={r.disclosed.source_url}>{r.disclosed.via ? `Issuer figure via ${r.disclosed.via}` : `${kind === "etf" ? "Issuer" : "Company"} figure`} as of {f.day(r.disclosed.as_of)}</ExtLink>
                ) : null}
                <span>{WHERE[r.coin]}</span>
                {r.coingecko_wallets != null ? <CgCheck ours={r.onchain} theirs={r.coingecko_wallets} coin={coinLabel(r.coin)} /> : null}
                {r.status === "above" ? <span>More on-chain than disclosed: the disclosed figure may be older than the latest purchases, or part of the coins may be held for others.</span> : null}
                {r.old && r.disclosed?.as_of ? <span>{OLD_NOTE}</span> : null}
                {kind === "government" && r.disclosed ? <span>Coingecko&apos;s figure covers all known holdings of this government; these wallets are one part of it.</span> : null}
                {r.status !== "not_attributed" && (r.onchain === 0 || (r.coverage !== null && r.coverage < 0.01)) ? <span>The attributed addresses hold {r.onchain === 0 ? "none" : "almost none"} of it now.</span> : null}
              </div>
              <ul className="grid gap-x-6 sm:grid-cols-2">
                {r.addresses.slice(0, SHOWN).map((a) => (
                  <li key={a.address} className="flex items-baseline justify-between gap-3 text-[12px]">
                    <ExtLink href={(EXPLORER[r.coin] ?? EXPLORER.ethereum)(a.address)} className="truncate">
                      {f.shortAddress(a.address)}
                    </ExtLink>
                    <span className={`tabular-nums ${a.amount ? "" : "text-dim"}`}>
                      {amt(a.amount)} {coinLabel(r.coin)}
                    </span>
                  </li>
                ))}
              </ul>
              {r.addresses.length > SHOWN && (
                <Link href={`/entity/${r.id}`} className="mt-1 inline-block text-[12px] text-dim underline decoration-dotted underline-offset-2 hover:text-foreground">
                  and {r.addresses.length - SHOWN} more on the holder page
                </Link>
              )}
            </div>
          </details>
          );
        })}
        {untracked.length ? (
          <>
            <p className="border-t border-border bg-panel-head/60 px-3 py-1.5 text-[12px] tracking-[0.12em] text-muted-foreground uppercase">
              On Coingecko, addresses not attributed yet
            </p>
            {untracked.map((g) => (
              <div key={`${g.id}:${g.coin}`} className={`${grid} border-t border-border px-3 py-1.5 text-[12px]`} title="Coingecko's figure. Not yet verified on-chain: no addresses attributed yet.">
                <span className="flex min-h-6 min-w-0 items-center gap-2.5">
                  <Logo src={logoOf({ id: g.id, name: g.name, kind: "government" })} name={g.name} size={16} />
                  <span className="w-14 shrink-0 text-dim" aria-hidden="true">
                    --
                  </span>
                  <span className="truncate">{g.name}</span>
                </span>
                <span className="text-muted-foreground">{coinLabel(g.coin)}</span>
                <span className="text-right text-dim">--</span>
                <span className="text-right text-dim tabular-nums">{f.usd(value(g))}</span>
                <span className="hidden items-center justify-end gap-2 tabular-nums sm:flex">
                  {amt(g.amount)}
                  <span className="w-[72px] text-right text-dim">unchecked</span>
                </span>
                <span className="hidden text-right text-dim tabular-nums sm:block">0</span>
              </div>
            ))}
          </>
        ) : null}
      </div>
      <p className="border-t border-border px-3 py-2 font-sans text-[12px] text-dim">
        Addresses attributed by our analyst or published by the holder itself, read on each chain: Bitcoin through mempool.space or blockstream.info, EVM chains through public RPC nodes (cross-checked with
        Coingecko&apos;s on-chain wallet balances), Hyperliquid through its API. {kind === "etf" ? "Issuer figures are read from each issuer's own page or API; the rest are being added." : <>{kind === "government" ? "Government figures" : "Disclosed holdings"}: Coingecko{kind === "treasury_company" ? ", or the company's own release where it is newer" : null}.</>}{" "}
        {kind === "government" ? "Mostly seized coins held in custody; Tron balances are not read yet. Governments under the line are on Coingecko with no addresses traced yet: their figure is Coingecko's, not checked on-chain. " : null}Click a row for its addresses.
      </p>
    </>
  );
}
