import { CgCredit } from "@/components/cg";
import { Panel } from "@/components/terminal/panel";
import { CoverageBar, ExtLink } from "@/components/ui";
import { type BtcEntity, btcData, read } from "@/lib/data";
import * as f from "@/lib/format";

const mempool = (a: string) => `https://mempool.space/address/${a}`;
const btc = (n: number | null | undefined) => (n === null || n === undefined ? "--" : n.toLocaleString("en-US", { maximumFractionDigits: n >= 1000 ? 0 : 2 }));
const grid = "grid grid-cols-[minmax(0,1fr)_88px_84px] items-baseline gap-x-3 sm:grid-cols-[minmax(0,1fr)_100px_90px_150px_64px]";

function Status({ e }: { e: BtcEntity }) {
  const c = e.coverage;
  const [label, cls] =
    c === null
      ? ["Issuer figure not sourced yet", "border-border-strong bg-none-bg text-none"]
      : c > 1.1
        ? ["Above disclosed", "border-link/40 text-link"]
        : c >= 0.98
          ? ["Verified on-chain", "border-verified/40 bg-verified-bg text-verified"]
          : ["Partly verified", "border-partial/40 bg-partial-bg text-partial"];
  return <span className={`inline-flex border px-1.5 py-px text-[10px] font-medium uppercase tracking-wider whitespace-nowrap ${cls}`}>{label}</span>;
}

/** Bitcoin ETFs or treasury companies: attributed addresses read on the Bitcoin chain, next to the disclosed figure. */
export function BtcHoldings({ kind, i = 0 }: { kind: "etf" | "treasury_company"; i?: number }) {
  const data = btcData();
  const list = (data?.entities ?? []).filter((e) => e.kind === kind);
  if (!data || !list.length) return null;
  const price = read<{ prices: Record<string, { usd: number | null }> }>("coingecko/mnav.json")?.prices.bitcoin?.usd ?? null;
  const total = list.reduce((a, e) => a + e.onchain_btc, 0);
  const etf = kind === "etf";

  return (
    <Panel
      id={etf ? "btc" : "btc-companies"}
      code="BTC"
      title={etf ? "Bitcoin ETFs and ETPs on Bitcoin" : "BTC treasury companies on Bitcoin"}
      meta={`${btc(total)} BTC at block ${data.block_height.toLocaleString("en-US")}`}
      i={i}
    >
      <div className={`${grid} h-7 px-3 text-[10px] uppercase tracking-[0.12em] text-muted-foreground`}>
        <span>{etf ? "Fund" : "Company"}</span>
        <span className="text-right">On-chain BTC</span>
        <span className="text-right">Value</span>
        <span className="hidden text-right sm:block">{etf ? "Issuer figure" : "Disclosed (CoinGecko)"}</span>
        <span className="hidden text-right sm:block">Addr.</span>
      </div>
      {list.map((e) => (
        <details key={e.id} className="group border-t border-border">
          <summary className={`${grid} cursor-pointer list-none px-3 py-1.5 text-[12px] hover:bg-muted/60 [&::-webkit-details-marker]:hidden`}>
            <span className="flex min-w-0 items-baseline gap-2.5">
              <span className="w-14 shrink-0 font-semibold text-accent">{e.ticker ?? "--"}</span>
              <span className="truncate">{e.name}</span>
            </span>
            <span className="text-right tabular-nums">{btc(e.onchain_btc)}</span>
            <span className="text-right text-muted-foreground tabular-nums">{f.usd(price ? e.onchain_btc * price : null)}</span>
            <span className="hidden text-right tabular-nums sm:block">
              {e.disclosed ? (
                <span className="flex items-center justify-end gap-2">
                  {btc(e.disclosed.btc)}
                  {e.coverage !== null && e.coverage > 1.1 ? <span className="w-[72px] text-link">{f.pct(e.coverage, { decimals: 0 })}</span> : <CoverageBar coverage={e.coverage} />}
                </span>
              ) : (
                <span className="text-dim">not sourced yet</span>
              )}
            </span>
            <span className="hidden text-right text-muted-foreground tabular-nums sm:block">
              {e.addresses.length}
              <span className="ml-1 inline-block transition-transform group-open:rotate-90">&rsaquo;</span>
            </span>
          </summary>
          <div className="border-t border-border bg-background/40 px-3 py-2">
            <div className="mb-1.5 flex flex-wrap items-center gap-2 text-[11px] text-muted-foreground">
              <Status e={e} />
              {e.coverage !== null && <span className="tabular-nums">{f.pct(e.coverage)} of the disclosed figure found</span>}
              {e.coverage !== null && e.coverage > 1.1 ? <span>More BTC on-chain than disclosed: the disclosed figure may be older than the latest purchases, or part of the coins may be held for others.</span> : null}
            </div>
            <ul className="grid gap-x-6 sm:grid-cols-2">
              {e.addresses.slice(0, 12).map((a) => (
                <li key={a.address} className="flex items-baseline justify-between gap-3 text-[11px]">
                  <ExtLink href={mempool(a.address)} className="truncate">
                    {f.shortAddress(a.address)}
                  </ExtLink>
                  <span className={`tabular-nums ${a.btc ? "" : "text-dim"}`}>{btc(a.btc)} BTC</span>
                </li>
              ))}
            </ul>
            {e.addresses.length > 12 && <p className="mt-1 text-[11px] text-dim">and {e.addresses.length - 12} more addresses</p>}
          </div>
        </details>
      ))}
      <p className="border-t border-border px-3 py-2 font-sans text-[11px] text-dim">
        Confirmed balances of addresses attributed by our analyst, read on the Bitcoin chain through{" "}
        <ExtLink href="https://mempool.space">mempool.space</ExtLink>. {etf ? "Issuer figures for these funds are being added." : <>Disclosed holdings: <CgCredit />.</>} Click a row for its
        addresses.
      </p>
    </Panel>
  );
}
