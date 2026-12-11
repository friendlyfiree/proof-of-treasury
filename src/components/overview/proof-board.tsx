import { VerifyCard } from "@/components/etf/verify-card";
import { ScopeTabs } from "@/components/overview/scope-tabs";
import type { MonRow } from "@/lib/etf-live";
import Link from "next/link";
import type { CSSProperties, ReactNode } from "react";
import { CgText } from "@/components/cg";
import { Logo } from "@/components/logo";
import * as f from "@/lib/format";
import { coinLabel } from "@/lib/mnav";
import type { HolderSummary, ProofMap } from "@/lib/proof-map";
import { OTHER_CHAINS, SOL_ONCHAIN, type SourceId, dataSource } from "@/lib/sources";

const KIND = { etf: "ETF", treasury_company: "CO.", government: "GOV" } as const;

/** Disclosed, attributed, found: the method in three numbers, right under the proof map. */
export function MethodBand({ map, addresses }: { map: ProofMap; addresses: number }) {
  const steps: { n: string; t: string; big: string; text: ReactNode; source: SourceId[] }[] = [
    { n: "01", t: "Disclosed", source: ["issuer", "cg-treasury-coin", "cg-simple-price"], big: f.usd(map.disclosed.usd), text: <>reported by {map.disclosed.holders} funds and companies: issuer pages and APIs for funds, Coingecko for companies. <CgText /></> },
    { n: "02", t: "Attributed", source: ["registry"], big: addresses.toLocaleString("en-US"), text: "custody addresses traced by our analyst, each with its evidence and a confidence level." },
    {
      n: "03",
      t: "Found",
      source: [...SOL_ONCHAIN, ...OTHER_CHAINS, "cg-simple-price"],
      big: f.pct(map.disclosed.usd ? map.disclosed.found / map.disclosed.usd : null, { decimals: 0 }),
      // the headline counts everything found; this counts each holder only up to its own figure, so the two differ on purpose
      text: `${f.usd(map.disclosed.found)} of the ${f.usd(map.disclosed.usd)} found on-chain today, each holder counted up to its own figure. ${map.funds.verified} of ${map.funds.checked} funds hold 98% or more.`,
    },
  ];
  return (
    <section aria-label="How it works" className="grid border border-border bg-card md:grid-cols-3">
      {steps.map((s, i) => (
        <div key={s.n} data-source={dataSource(s.source)} className={`rise relative px-5 py-4 ${i > 0 ? "border-t border-border md:border-t-0 md:border-l" : ""}`} style={{ "--i": i } as CSSProperties}>
          <p className="text-[12px] tracking-[0.2em] text-accent">
            {s.n} <span className="text-foreground">{s.t.toUpperCase()}</span>
          </p>
          <p className={`mt-2 text-[30px] leading-none tabular-nums ${i === 2 ? "text-verified" : ""}`}>{s.big}</p>
          <p className="mt-2 font-sans text-[13px] text-muted-foreground">{s.text}</p>
          {i < 2 ? (
            <span className="absolute top-1/2 -right-[9px] z-10 hidden size-4 -translate-y-1/2 items-center justify-center border border-border bg-background text-[12px] text-accent md:flex" aria-hidden="true">
              &rsaquo;
            </span>
          ) : null}
        </div>
      ))}
    </section>
  );
}

function Row({ h, right, tone }: { h: HolderSummary; right: ReactNode; tone: "verified" | "partial" }) {
  const fill = Math.min(h.coverage ?? 0, 1) * 100;
  const short = f.shortName(h.name, h.kind);
  return (
    <li>
      <Link href={h.href} className="group relative flex items-center gap-3 overflow-hidden border-t border-border px-3 py-2 text-[12px] hover:bg-muted/60">
        <span className={`absolute inset-y-0 left-0 ${tone === "verified" ? "bg-verified/10" : "bg-partial/10"}`} style={{ width: `${fill}%` }} aria-hidden="true" />
        <Logo src={h.logo} name={h.name} size={16} className="relative" />
        <span className={`relative w-16 shrink-0 truncate font-semibold ${tone === "verified" ? "text-verified" : "text-partial"}`}>{h.label}</span>
        <span className="relative min-w-0 flex-1 truncate font-sans text-[12px] text-muted-foreground group-hover:text-foreground">{short === h.label ? h.name : short}</span>
        <span className="relative hidden gap-1 sm:flex">
          {h.coins.map((c) => (
            <span key={c} className="border border-border px-1 text-[12px] tracking-wider text-dim">
              {coinLabel(c)}
            </span>
          ))}
        </span>
        <span className="relative w-[118px] shrink-0 text-right tabular-nums">{right}</span>
      </Link>
    </li>
  );
}

function List({ list }: { list: HolderSummary[] }) {
  return (
    <ul>
      {list.slice(0, 8).map((h) => (
        <Row key={h.id} h={h} tone="verified" right={<>{f.usd(h.usd)} <span className="text-[12px] text-muted-foreground">{KIND[h.kind]}</span></>} />
      ))}
    </ul>
  );
}

/**
 * Funds and companies at 98% or more of what they disclose, by value, next to the check anyone can run: with `verify`,
 * the visitor's browser re-reads every SOL ETF account; without it, the largest amounts not yet found on-chain.
 * Old disclosures are left out.
 */
export function ProofBoard({ list, verify }: { list: HolderSummary[]; verify?: MonRow[] }) {
  const scored = list.filter((h) => h.kind !== "government" && h.coverage !== null && !h.old_as_of);
  const found = scored.filter((h) => h.status === "matches" || h.status === "above").sort((a, b) => b.usd - a.usd);
  const solFound = found.filter((h) => h.coins.includes("solana"));
  const gaps = scored
    .filter((h) => h.status === "partial" || h.status === "not_found")
    .map((h) => ({ h, gap: h.disclosed_usd - h.found_usd }))
    .sort((a, b) => b.gap - a.gap);
  const head = "flex flex-wrap items-baseline justify-between gap-x-3 px-3 py-2 text-[12px] tracking-[0.14em] uppercase";
  return (
    <div className="grid md:grid-cols-2 md:divide-x md:divide-border">
      <div className="min-w-0">
        {solFound.length && solFound.length < found.length ? (
          // Solana first: the holders of SOL open, every chain one click away
          <ScopeTabs
            title={<span className="text-verified">98%+ of disclosure found</span>}
            label="Holders shown"
            className={head}
            tabs={[
              { key: "sol", label: `SOL ${solFound.length}`, hint: `${solFound.length} holders of SOL, by value`, body: <List list={solFound} /> },
              { key: "all", label: `All ${found.length}`, hint: `${found.length} holders on every chain, by value`, body: <List list={found} /> },
            ]}
          />
        ) : (
          <>
            <p className={`${head} text-verified`}>
              98%+ of disclosure found <span className="text-muted-foreground">{found.length} holders, by value</span>
            </p>
            <List list={found} />
          </>
        )}
      </div>
      {verify?.length ? (
        <div className="flex min-w-0 flex-col border-t border-border md:border-t-0">
          <p className={`${head} text-accent`}>
            Check it yourself <span className="text-muted-foreground">{verify.length} SOL ETFs, live from your browser</span>
          </p>
          <VerifyCard rows={verify} chips />
        </div>
      ) : (
        <div className="min-w-0 border-t border-border md:border-t-0">
          <p className={`${head} text-partial`}>
            Not yet found on-chain <span className="text-muted-foreground">largest amounts first</span>
          </p>
          <ul>
            {gaps.slice(0, 8).map(({ h, gap }) => (
              <Row key={h.id} h={h} tone="partial" right={<>{f.usd(gap)} <span className="text-[12px] text-muted-foreground">{f.pct(h.coverage, { decimals: 0 })}</span></>} />
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}

/** Government holdings we read on-chain: mostly seized coins in custody, and reserves a government publishes. */
export function GovernmentList({ list }: { list: HolderSummary[] }) {
  const gov = list.filter((h) => h.kind === "government" && h.usd >= f.DUST_USD).sort((a, b) => b.usd - a.usd);
  return (
    <ul>
      {gov.map((h) => (
        <li key={h.id}>
          <Link href={h.href} className="flex items-baseline gap-3 border-t border-border px-3 py-1.5 text-[12px] first:border-t-0 hover:bg-muted/60">
            <Logo src={h.logo} name={h.name} size={14} className="self-center" />
            <span className="w-12 shrink-0 font-semibold text-accent">{h.label}</span>
            <span className="min-w-0 flex-1 truncate font-sans text-muted-foreground">{f.shortName(h.name, "government")}</span>
            <span className="text-[12px] text-dim">{h.coins.map(coinLabel).join(" ")}</span>
            <span className="w-16 text-right tabular-nums">{f.usd(h.usd)}</span>
          </Link>
        </li>
      ))}
    </ul>
  );
}
