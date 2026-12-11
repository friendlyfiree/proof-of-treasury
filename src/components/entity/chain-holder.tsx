import Link from "next/link";
import type { CreditKind } from "@/components/cg";
import { EXPLORER, WHERE } from "@/components/chain/chain-holdings";
import { NewsPanel } from "@/components/entity/news-panel";
import { TokenizedShares } from "@/components/entity/tokenized-shares";
import { WhyPanel } from "@/components/entity/why-panel";
import { Panel } from "@/components/terminal/panel";
import { Ago } from "@/components/terminal/ago";
import { Logo } from "@/components/logo";
import { CoverageBadge, CoverageBar, ExtLink } from "@/components/ui";
import { holderCase } from "@/lib/cases";
import { logoOf } from "@/lib/logos";
import * as f from "@/lib/format";
import { type ChainHolder, publishedByHolder } from "@/lib/holder";
import { coinPrice, newsFor, tokenized } from "@/lib/data";
import { coinLabel } from "@/lib/mnav";
import { TX_URL } from "@/lib/transfers";
import { feedFor } from "@/lib/verify";
import { type SourceId, dataSource } from "@/lib/sources";

const th = "h-7 px-3 text-left text-[12px] font-medium uppercase tracking-[0.12em] text-muted-foreground whitespace-nowrap";
const thNum = `${th} text-right`;
const td = "px-3 py-1.5 whitespace-nowrap";
const tdNum = `${td} text-right tabular-nums`;

const BACK = {
  etf: { href: "/etfs#chains", label: "ETFs", tag: "ETF / ETP" },
  treasury_company: { href: "/treasuries#chains-companies", label: "TREASURIES", tag: "TREASURY CO." },
  government: { href: "/treasuries#chains-governments", label: "GOVERNMENTS", tag: "GOVERNMENT" },
} as const;

const amt = (n: number | null | undefined) => (n === null || n === undefined ? "--" : f.sol(n));

/** Each coin of a holder on Bitcoin and EVM chains: what it discloses next to what its attributed addresses hold. */
/** USD at Coingecko prices; a Coingecko wallet reading in the table adds the on-chain credit. */
/** GeckoTerminal joins the Coingecko API credit when Coingecko's on-chain API read any of the holder's addresses. */
export const coinCredit = (h: ChainHolder): CreditKind[] =>
  h.coins.some((r) => r.coingecko_wallets != null || r.addresses.some((a) => a.source === "coingecko")) ? ["cg", "gt"] : ["cg"];

export function CoinTable({ h }: { h: ChainHolder }) {
  const gov = h.kind === "government";
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-[12px]">
        <thead>
          <tr className="border-b border-border">
            <th className={th}>Coin</th>
            <th className={thNum}>On-chain</th>
            <th className={thNum}>Value</th>
            <th className={thNum}>{gov ? "Coingecko figure" : "Disclosed"}</th>
            <th className={th}>{gov ? "Share" : "Coverage"}</th>
            <th className={th}>Source</th>
          </tr>
        </thead>
        <tbody>
          {h.coins.map((r) => (
            <tr key={r.key} className="border-b border-border last:border-0 align-top">
              <td className={td}>
                <span className="font-semibold text-accent">{coinLabel(r.coin)}</span>
                <span className="hidden max-w-[260px] font-sans text-[12px] whitespace-normal text-dim sm:block">{WHERE[r.coin]}</span>
              </td>
              <td className={tdNum}>
                {amt(r.onchain)}
                {r.coingecko_wallets != null ? (
                  <span className="block text-[12px] text-dim">
                    Coingecko reading {amt(r.coingecko_wallets)}
                  </span>
                ) : null}
              </td>
              <td className={`${tdNum} text-muted-foreground`}>{f.usd(r.usd)}</td>
              <td className={tdNum}>{r.disclosed ? amt(r.disclosed.amount) : <span className="text-dim">{gov ? "not tracked" : "not sourced yet"}</span>}</td>
              <td className={td}>{gov ? <span className="tabular-nums">{f.pct(r.coverage)}</span> : <CoverageBar coverage={r.coverage} />}</td>
              <td className={`${td} text-[12px]`}>
                {r.disclosed?.source === "issuer" && r.disclosed.source_url ? (
                  <ExtLink href={r.disclosed.source_url}>
                    {r.disclosed.via ? `Issuer via ${r.disclosed.via}` : h.kind === "etf" ? "Issuer" : "Company"}, {f.day(r.disclosed.as_of)}
                  </ExtLink>
                ) : r.disclosed?.source === "coingecko" ? (
                  "Coingecko"
                ) : (
                  <span className="text-dim">--</span>
                )}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/** Page of a fund, company or government whose addresses are on Bitcoin or EVM chains. */
export function ChainHolderPage({ h }: { h: ChainHolder }) {
  const back = BACK[h.kind];
  const feed = feedFor(h.id);
  // the holder's own coins at their price, other coins it moved (a stablecoin, say) at Coingecko's snapshot price
  const price = new Map(h.coins.map((r) => [r.coin, r.price]));
  const usdOf = (coin: string, n: number) => {
    const p = price.get(coin) ?? coinPrice(coin);
    return p ? n * p : null;
  };
  const month = h.transfers.filter((t) => t.time > h.transfers_at - 30 * 86_400_000);
  const net = month.reduce((s, t) => s + (usdOf(t.coin, t.amount) ?? 0) * (t.type === "IN" ? 1 : -1), 0);
  const gap = h.status === "partial" || h.status === "not_found";
  const cg = h.coins.find((r) => r.disclosed);
  const why = holderCase(h.id);
  // sources mode: what this holder's figures are read from
  const has = (p: (c: string) => boolean) => h.coins.some((r) => p(r.coin));
  const chainSrc: SourceId[] = [
    ...(h.coins.some((r) => r.addresses.some((a) => a.source === "coingecko")) ? (["cg-wallet-balances"] as const) : []),
    ...(has((c) => c !== "bitcoin" && c !== "hyperliquid") ? (["evm-balance"] as const) : []),
    ...(h.coins.some((r) => r.addresses.some((a) => a.source === "p-chain")) ? (["avax-p-chain"] as const) : []),
    ...(has((c) => c === "hyperliquid") ? (["hyperliquid"] as const) : []),
    ...(has((c) => c === "bitcoin") ? (["esplora"] as const) : []),
  ];
  const discSrc: SourceId[] = [h.kind === "etf" ? "issuer" : h.kind === "government" ? "cg-treasury-entity" : "cg-treasury-coin"];
  // Arbitrum transfers come from Coingecko's on-chain API, the other EVM chains from Blockscout and Routescan
  const cgFlows = has((c) => c === "rain");
  const flowSrc: SourceId[] = [
    ...(cgFlows ? (["cg-wallet-transfers"] as const) : []),
    ...(has((c) => c !== "bitcoin" && c !== "rain") ? (["evm-transfers"] as const) : []),
    ...(has((c) => c === "bitcoin") ? (["esplora"] as const) : []),
    "cg-market-chart",
  ];
  const kpis = [
    { l: "On-chain value", s: [...chainSrc, "cg-simple-price"] as SourceId[], v: f.usd(h.usd), note: `${h.coins.map((r) => coinLabel(r.coin)).join(", ")}. Prices: Coingecko` },
    {
      l: h.kind === "government" ? "Known holdings" : "Coverage",
      s: [...discSrc, ...chainSrc],
      v: h.kind === "government" ? (cg ? <span className="tabular-nums">{f.pct(cg.coverage)}</span> : <span className="text-muted-foreground">not tracked</span>) : <CoverageBar coverage={h.coverage} />,
      note: h.kind === "government" ? (cg ? `of Coingecko's ${coinLabel(cg.coin)} figure` : "no Coingecko figure") : "on-chain / disclosed, by value",
    },
    { l: "Addresses", s: ["registry"] as SourceId[], v: h.addresses.toLocaleString("en-US"), note: publishedByHolder(h) ? "published by the holder" : "attributed by our analyst" },
    { l: "Net flow, 30d", s: flowSrc, v: <span className={net > 0 ? "text-positive" : net < 0 ? "text-negative" : ""}>{month.length ? `${net > 0 ? "+" : net < 0 ? "-" : ""}${f.usd(Math.abs(net))}` : "--"}</span>, note: (
        <>
          {month.length ? `${f.count(month.length, "transfer")} of $1,000+` : "none of $1,000+ in 30 days"}
          {h.transfers[0] ? (
            <>
              , last <Ago t={h.transfers[0].time} />
            </>
          ) : null}
        </>
      ) },
  ];
  const addresses = h.coins.flatMap((r) => r.addresses.map((a) => ({ ...a, coin: r.coin }))).sort((a, b) => (usdOf(b.coin, b.amount) ?? 0) - (usdOf(a.coin, a.amount) ?? 0));

  return (
    <div className="space-y-3">
      <header className="border border-border bg-card">
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2 border-b border-border px-4 py-3">
          <Link href={back.href} className="text-[12px] tracking-wider text-muted-foreground hover:text-accent">
            &larr; {back.label}
          </Link>
          <Logo src={logoOf(h)} name={h.name} size={28} />
          {h.ticker && <span className="text-[22px] font-semibold tracking-tight text-accent">{h.ticker}</span>}
          <h1 className="font-sans text-[20px] font-medium tracking-tight">{h.name}</h1>
          {feed ? (
            <a href={feed} className="text-[12px] tracking-wider text-muted-foreground hover:text-accent" title="What it reports next to what the chain shows, as JSON">
              JSON
            </a>
          ) : null}
          {h.kind !== "government" ? <CoverageBadge status={h.status} oldAsOf={h.old_as_of} /> : null}
          <span className="border border-border-strong px-1.5 text-[12px] tracking-wider text-muted-foreground">{back.tag}</span>
          {h.country ? <span className="text-[12px] text-muted-foreground">{h.country}</span> : null}
          <span className="ml-auto flex items-center gap-3">
            {why ? (
              <a href="#why" className="text-[12px] tracking-wider text-accent hover:underline">
                WHY THESE ADDRESSES &darr;
              </a>
            ) : null}
            <Link href={`/receipt/${h.id}?verify=1`} className="flex h-7 items-center bg-accent px-2.5 text-[12px] font-semibold tracking-wider text-accent-foreground hover:brightness-110">
              VERIFY LIVE
            </Link>
          </span>
        </div>
        <dl className="grid grid-cols-2 divide-border sm:grid-cols-4 sm:divide-x">
          {kpis.map((k) => (
            <div key={k.l} data-source={dataSource(k.s)} data-source-at="title" className="min-w-0 px-4 py-2.5">
              <dt className="text-[12px] uppercase tracking-[0.16em] text-muted-foreground">{k.l}</dt>
              <dd className="mt-1 text-[20px] tabular-nums">{k.v}</dd>
              <dd className="text-[12px] text-dim">{k.note}</dd>
            </div>
          ))}
        </dl>
        {gap ? (
          <p className="border-t border-border bg-partial-bg px-4 py-2 font-sans text-[12px]">
            Part of the disclosed holdings is not yet found on-chain. Usually some custody addresses are not attributed yet, or coins are staked where we do not read them
            yet; it is not a finding about the {h.kind === "etf" ? "fund" : "company"}.
          </p>
        ) : null}
        {h.kind === "government" ? (
          <p className="border-t border-border px-4 py-2 font-sans text-[12px] text-muted-foreground">
            {publishedByHolder(h) ? null : "Mostly seized coins held in custody. "}Coingecko&apos;s figure covers all known holdings of this government. {h.scope_note ?? "These addresses are the part we attributed."}
          </p>
        ) : h.scope_note ? (
          <p className="border-t border-border px-4 py-2 font-sans text-[12px] text-muted-foreground">{h.scope_note}</p>
        ) : null}
      </header>

      <Panel code="HOLD" title="Disclosed vs on-chain" meta="Issuer or Coingecko figure and attributed addresses, daily" credit={coinCredit(h)} source={[...discSrc, ...chainSrc]} i={0}>
        <CoinTable h={h} />
      </Panel>

      {why ? (
        <WhyPanel
          id={h.id}
          c={why}
          status={h.status}
          coverage={h.coverage}
          asOf={null}
          oldAsOf={h.old_as_of}
          test={null}
          verify
          note={h.kind === "government" ? "A government figure covers all its known holdings, so these addresses are compared with it only in part." : undefined}
          i={1}
        />
      ) : null}

      <div className="grid grid-cols-1 gap-3 xl:grid-cols-12">
        <div className="xl:col-span-7">
          <Panel code="FLOW" title="Latest transfers" meta={<Link href="/#live" className="hover:text-foreground">Live feed &rarr;</Link>} credit={cgFlows ? ["cg", "gt"] : "cg"} source={flowSrc} i={1}>
            {h.recurring ? (
              <p className="border-b border-border px-3 py-2 font-sans text-[12px] leading-relaxed text-muted-foreground">
                <span className="mr-1.5 font-mono text-[12px] tracking-wider text-accent uppercase">{h.recurring.label}</span>
                {h.recurring.description}{" "}
                <a href={(EXPLORER[h.coins[0]?.coin] ?? EXPLORER.bitcoin)(h.recurring.to)} target="_blank" rel="noreferrer" className="font-mono text-link hover:underline">
                  {h.recurring.to.slice(0, 6)}...{h.recurring.to.slice(-4)}
                </a>
              </p>
            ) : null}
            {h.transfers.length ? (
              <div className="overflow-x-auto">
              <table className="w-full text-[12px]">
                <thead>
                  <tr className="border-b border-border">
                    <th className={th}>When</th>
                    <th className={th}>Chain</th>
                    <th className={th}>Side</th>
                    <th className={thNum}>Amount</th>
                    <th className={thNum}>Value</th>
                    <th className={thNum}>Tx</th>
                  </tr>
                </thead>
                <tbody>
                  {h.transfers.slice(0, 20).map((t) => (
                    <tr key={`${t.tx}:${t.coin}`} className="border-b border-border last:border-0">
                      <td className={`${td} text-muted-foreground`}>
                        <Ago t={t.time} />
                      </td>
                      <td className={`${td} capitalize`}>{t.chain}</td>
                      <td className={td}>
                        <span className={`border px-1 text-[12px] ${t.type === "IN" ? "border-positive/40 text-positive" : "border-negative/40 text-negative"}`}>{t.type}</span>
                      </td>
                      <td className={tdNum}>
                        {amt(t.amount)} <span className="text-dim">{coinLabel(t.coin)}</span>
                      </td>
                      <td className={`${tdNum} text-muted-foreground`}>{f.usd(usdOf(t.coin, t.amount))}</td>
                      <td className={tdNum}>
                        <ExtLink href={TX_URL[t.chain](t.tx)}>{t.tx.slice(0, 6)}</ExtLink>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
              </div>
            ) : (
              <p className="px-3 py-3 font-sans text-[12px] text-muted-foreground">No transfers of $1,000 or more in the last {h.transfers_days} days.</p>
            )}
          </Panel>
        </div>
        <div className="space-y-3 xl:col-span-5">
          <TokenizedShares t={tokenized(h.id)} i={2} />
          <Panel code="ADDR" title="Attributed addresses" meta={f.count(h.addresses, "address", "addresses")} source={["registry", ...chainSrc]} i={2}>
            <ul className="divide-y divide-border">
              {addresses.slice(0, 40).map((a) => {
                const w = h.wallets.get(a.address.toLowerCase());
                return (
                  <li key={`${a.coin}:${a.address}`} className="px-3 py-1.5 text-[12px]">
                    <div className="flex items-baseline justify-between gap-3">
                      <ExtLink href={(EXPLORER[a.coin] ?? EXPLORER.ethereum)(a.address)} className="truncate">
                        {f.shortAddress(a.address)}
                      </ExtLink>
                      <span className={`tabular-nums ${a.amount ? "" : "text-dim"}`}>
                        {a.source ? (
                          <span
                            className="mr-2 text-dim"
                            title={a.source === "p-chain" ? "Read from Avalanche's P-Chain APIs" : a.reason ? `RPC counts: ${a.reason}` : `Coingecko ${amt(a.coingecko ?? 0)}, RPC ${amt(a.rpc ?? 0)}`}
                          >
                            {a.source === "coingecko" ? "Coingecko" : a.source === "p-chain" ? "P-Chain" : "RPC"}
                          </span>
                        ) : null}
                        {amt(a.amount)} {coinLabel(a.coin)}
                      </span>
                    </div>
                    {w ? (
                      <p className="mt-0.5 font-sans text-[12px] text-dim">
                        {[w.custodian, w.role !== "unclassified" ? w.role : null, `confidence ${Math.round(w.confidence * 100)}%`].filter(Boolean).join(", ")}
                      </p>
                    ) : a.note ? (
                      <p className="mt-0.5 font-sans text-[12px] text-dim">{a.note}</p>
                    ) : a.from ? (
                      <p className="mt-0.5 font-sans text-[12px] text-dim">followed from {f.shortAddress(a.from)}: the same coins, moved on to a fresh address</p>
                    ) : null}
                  </li>
                );
              })}
            </ul>
            {addresses.length > 40 ? <p className="border-t border-border px-3 py-2 text-[12px] text-dim">and {addresses.length - 40} more addresses</p> : null}
          </Panel>
        </div>
      </div>

      <NewsPanel news={newsFor(h.id)} about={h.kind === "etf" ? "this fund" : h.kind === "government" ? "this government" : "this company"} i={3} />
    </div>
  );
}
