import Link from "next/link";
import type { CSSProperties } from "react";
import { Credit } from "@/components/cg";
import { walletCredit } from "@/lib/data";
import { OTHER_CHAINS, SOL_ONCHAIN, dataSource } from "@/lib/sources";
import { Logo } from "@/components/logo";
import { ProofPulse } from "@/components/overview/proof-pulse";
import * as f from "@/lib/format";
import { coinLabel } from "@/lib/mnav";
import type { ProofMap as Map, ProofTile } from "@/lib/proof-map";
import { quoteChange, quotePrice, quoteTitle, quoteTone } from "@/lib/quote";
import type { Status } from "@/lib/status";

type Tone = { box: string; text: string; fill: string; swatch: string; label: string };
const TONE = {
  verified: { box: "border-verified/50", text: "text-verified", fill: "verified", swatch: "bg-verified/30", label: "Matches disclosure, 98% to 102%" },
  partial: { box: "border-partial/50", text: "text-partial", fill: "partial", swatch: "bg-partial/30", label: "Partly found" },
  above: { box: "border-link/50", text: "text-link", fill: "link", swatch: "bg-link/30", label: "Above disclosure" },
  none: { box: "border-border-strong bg-none-bg", text: "text-foreground", fill: "", swatch: "", label: "No disclosed figure yet" },
  government: { box: "border-dashed border-muted-foreground/45 bg-muted/40", text: "text-foreground", fill: "", swatch: "", label: "Government custody" },
} satisfies Record<string, Tone>;

const KEY: Record<Status, keyof typeof TONE> = { matches: "verified", above: "above", partial: "partial", not_found: "partial", not_attributed: "none", zero: "none", no_figure: "none" };
const toneKey = (t: ProofTile): keyof typeof TONE => (t.kind === "government" ? "government" : KEY[t.status]);
const tone = (t: ProofTile): Tone => TONE[toneKey(t)];

/** How much text fits: 3 name and value, 2 value, 1 ticker, 0 color only. k scales the thresholds for the narrow phone map. */
const fit = (t: { w: number; h: number }, k = 1) => (t.w >= 15 * k && t.h >= 19 * k ? 3 : t.w >= 8 * k && t.h >= 11 * k ? 2 : t.w >= 4.5 * k && t.h >= 6 * k ? 1 : 0);
/** Shown from the level it needs: on phones (map about 340px wide) and from sm up (about 560px and more). */
const show = (t: { w: number; h: number }, need: number, display: "block" | "flex" = "block") =>
  fit(t, 2.6) >= need ? display : fit(t) >= need ? (display === "flex" ? "hidden sm:flex" : "hidden sm:block") : "hidden";

const box = (t: { x: number; y: number; w: number; h: number }, i: number) =>
  ({ left: `${t.x}%`, top: `${t.y}%`, width: `${t.w}%`, height: `${t.h}%`, "--i": i }) as CSSProperties;

/** Every holder we read on-chain, sized by the value at its attributed addresses and colored by how much of its disclosed figure that covers. */
/** With `fill`, the map grows on desktop to the height of the column beside it, so both columns end together. */
export function ProofMap({ map, recent, solana = false, pulse = true, fill = false, etf = false }: { map: Map; recent: { id: string; time: number; type: "IN" | "OUT" }[]; solana?: boolean; pulse?: boolean; fill?: boolean; etf?: boolean }) {
  const shown = new Set(map.tiles.map(toneKey));
  return (
    <figure
      className={`m-0 ${fill ? "lg:flex lg:flex-1 lg:flex-col" : ""}`}
      data-source={etf ? dataSource(SOL_ONCHAIN, "issuer", "cg-simple-price", "av-quote") : dataSource(SOL_ONCHAIN, solana ? [] : OTHER_CHAINS, "issuer", solana ? "cg-treasury-coin" : "cg-treasury-entity", "cg-simple-price")}
    >
      <div className={`relative w-full ${fill ? "aspect-[23/20] lg:aspect-auto lg:min-h-[420px] lg:flex-1" : "aspect-[3/2]"}`} role="group" aria-label="Holdings found on-chain, by holder">
        {map.tiles.map((t, i) => {
          const tn = tone(t);
          const coins = t.coins.map(coinLabel).join(" ");
          // a figure over 92 days old keeps its result and says how old it is: "60% of Dec 2025"
          const cov = t.coverage === null ? null : `${f.pct(t.coverage, { decimals: 0 })}${t.old_as_of ? ` of ${f.day(t.old_as_of).replace(/^\d+ /, "")}` : ""}`;
          // the Solana map speaks SOL; its largest tiles show the amount as a headline
          const sol = solana && t.sol ? t.sol : null;
          const headline = sol !== null && t.w >= 20 && t.h >= 22;
          // a tile taller than most of the map keeps its amount near the top, where the first screen shows it
          const tall = headline && t.h >= 60;
          // where the gauge's level line would cross the ticker or name (map about 300 px tall on phones, 700 px on desktop), the text sits on a chip
          const chip =
            t.coverage !== null && tn.fill && [300, 700].some((H) => ((y) => y > 2 && y < 42)((1 - Math.min(t.coverage!, 1)) * (t.h / 100) * H))
              ? "w-fit max-w-full -mx-1 px-1 bg-background/85"
              : "";
          return (
            <Link
              key={t.id}
              href={t.href}
              data-holder={t.id}
              style={box(t, i)}
              title={`${t.name}: ${etf && t.sol ? `${f.sol(t.sol, "detailed")} SOL` : f.usd(t.usd)} on-chain${etf ? "" : ` in ${coins}`}${cov ? `, ${f.pct(t.coverage, { decimals: 1 })} of the disclosed figure${t.old_as_of ? ` of ${f.day(t.old_as_of)}` : ""}` : ""}${t.quote ? `; ${quoteTitle(t.quote)}` : ""}`}
              className="pm-tile group absolute p-[2px] outline-none"
            >
              <span className={`relative flex h-full w-full flex-col overflow-hidden border bg-background/70 px-2 py-1.5 transition-[filter] group-hover:brightness-150 group-focus-visible:ring-2 group-focus-visible:ring-ring ${tn.box}`}>
                {t.coverage !== null && tn.fill ? (
                  <span
                    data-tone={tn.fill}
                    className="pm-fill absolute inset-x-0 bottom-0"
                    style={{ height: `${Math.min(t.coverage, 1) * 100}%`, "--i": i } as CSSProperties}
                    aria-hidden="true"
                  />
                ) : null}
                <span className={`relative min-w-0 items-center gap-1.5 leading-none font-semibold ${chip} ${tn.text} ${fit(t) === 3 ? "text-[13px] sm:text-[15px]" : fit(t) === 2 ? "text-[12px] sm:text-[12px]" : "text-[12px]"} ${show(t, 1, "flex")}`}>
                  {/* the narrowest tiles have room for the ticker alone */}
                  <span className={t.w < 9.5 ? "hidden" : show(t, 2)}>
                    <Logo src={t.logo} name={t.name} size={fit(t) === 3 ? 18 : 14} />
                  </span>
                  <span className="truncate">{t.label}</span>
                </span>
                <span className={`relative mt-1 truncate font-sans text-[12px] text-muted-foreground ${chip} ${show(t, 3)}`}>{t.name}</span>
                {t.quote ? (
                  // under the fund: its share price change on the last trading day, the price itself where there is room
                  <span className={`relative mt-1 items-baseline gap-1.5 text-[12px] leading-none tabular-nums ${chip} ${show(t, 2, "flex")}`}>
                    <span className={`shrink-0 font-semibold ${quoteTone(t.quote)} ${t.w < 9.5 ? "hidden xl:inline" : ""}`}>{t.w < 9.5 ? f.pct(t.quote.change_pct, { signed: true, decimals: 2 }) : quoteChange(t.quote)}</span>
                    <span className={`truncate text-muted-foreground ${show(t, 3)}`}>
                      {quotePrice(t.quote)}
                      {t.quote.venue ? ` ${t.quote.venue}` : ""}
                    </span>
                  </span>
                ) : null}
                <span className={`relative ${tall ? "mt-4" : "mt-auto"} flex flex-col`}>
                {headline ? (
                  <span className={`relative text-[clamp(22px,2.2vw,34px)] leading-none font-medium tracking-tight text-foreground tabular-nums ${show(t, 3)}`}>
                    {f.sol(sol)}
                    <span className="ml-1.5 text-[13px] font-normal tracking-normal text-muted-foreground">SOL</span>
                  </span>
                ) : null}
                <span className={`relative ${headline ? "sm:mt-2" : ""} items-baseline justify-between gap-2 text-[12px] tabular-nums ${show(t, 2, "flex")}`}>
                  {headline && fit(t, 2.6) >= 3 ? (
                    <span className="truncate">{f.usd(t.usd)}</span>
                  ) : headline ? (
                    <span className="truncate">
                      <span className="sm:hidden">{f.sol(sol)} SOL</span>
                      <span className="hidden sm:inline">{f.usd(t.usd)}</span>
                    </span>
                  ) : (
                    <span className="truncate">{sol !== null ? `${f.sol(sol)}${t.w >= 11 ? " SOL" : ""}` : f.usd(t.usd)}</span>
                  )}
                  <span className={`truncate text-[12px] text-muted-foreground ${show(t, 3)}`}>{cov ?? coins}</span>
                </span>
                </span>
                <span className="pm-dot live-dot absolute top-1.5 right-1.5 hidden size-1.5" aria-hidden="true" />
              </span>
            </Link>
          );
        })}
        {map.rest ? (
          <div style={box(map.rest, map.tiles.length)} className="pm-tile absolute p-[2px]" title={`${map.rest.count} smaller holders, ${f.usd(map.rest.usd)} on-chain`}>
            <span className="flex h-full w-full items-center justify-center border border-border bg-background/60 text-center text-[12px] leading-tight text-dim">
              <span className={show(map.rest, 1)}>+{map.rest.count}</span>
            </span>
          </div>
        ) : null}
      </div>
      <figcaption className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-[12px] tracking-wider text-muted-foreground uppercase">
        {(["verified", "partial", "above", "none", "government"] as const).filter((k) => shown.has(k)).map((k) => (
          <span key={k} className="flex items-center gap-1.5">
            <span className={`size-2.5 border ${TONE[k].box} ${TONE[k].swatch}`} aria-hidden="true" />
            {TONE[k].label}
          </span>
        ))}
        <span className="flex items-center gap-1.5">
          <span className="live-dot size-1.5 bg-positive" aria-hidden="true" />
          Moved coins in the last 24 h
        </span>
        <span className="w-full font-sans text-[12px] tracking-normal text-dim normal-case">
          {etf
            ? "Each tile is a SOL ETF or ETP, sized by the SOL found at its addresses (the smallest are drawn at a minimum size so they stay readable) and filled up to the share of its reported holdings found there. Under each fund: its share price change on the last trading day."
            : `Each tile is a holder, sized by the value found at the addresses we attributed to it, ${solana ? "in SOL on Solana" : "on every chain we read"}, and filled up to the share of its disclosed holdings found there.`}
        </span>
        <Credit kind={walletCredit({ evm: !solana }) ?? "cg"} />
        {etf ? <span className="font-sans text-[12px] tracking-normal text-muted-foreground normal-case">Share prices: Alpha Vantage</span> : null}
      </figcaption>
      {pulse ? <ProofPulse recent={recent} /> : null}
    </figure>
  );
}
