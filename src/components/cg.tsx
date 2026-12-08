import type { ReactNode } from "react";

// Coingecko attribution as its attribution guide asks: one credit next to each data set, linked to the API page
// (on-chain data to GeckoTerminal), with the official logos from the Coingecko Brand Kit (unmodified, the versions
// made for dark backgrounds).
export const CG_URL = "https://www.coingecko.com/en/api?utm_source=proof-of-treasury&utm_medium=referral";
/** GeckoTerminal, for the on-chain data from the /onchain endpoints. */
export const GT_URL = "https://www.geckoterminal.com/?utm_source=proof-of-treasury&utm_medium=referral";

/** cg: Coingecko API data (public treasury, coins, prices, RWA, news). gt: on-chain data from its /onchain endpoints. */
export type CreditKind = "cg" | "gt";

// Both logos at one height; 23 px puts both lockups at the guide's 120 px minimum width or more (126 and 121 px).
const LOGO_H = 23;
const LOGOS: Record<CreditKind, { text: string; href: string; src: string; alt: string; w: number; h: number }> = {
  cg: { text: "Data powered by", href: CG_URL, src: "/brand/coingecko-api-lockup-dark.svg", alt: "Coingecko API", w: 1000, h: 182 },
  gt: { text: "On-chain data powered by", href: GT_URL, src: "/brand/geckoterminal-lockup-dark.svg", alt: "GeckoTerminal", w: 1002, h: 191 },
};

/** The credit with its logo: "Data powered by" + Coingecko API, or "On-chain data powered by" + GeckoTerminal. Both kinds sit in one line. */
export function Credit({ kind, className = "" }: { kind: CreditKind | CreditKind[]; className?: string }) {
  const kinds = Array.isArray(kind) ? kind : [kind];
  return (
    <span data-credit={kinds.join(" ")} className={`inline-flex flex-wrap items-center gap-x-6 gap-y-2 ${className}`}>
      {kinds.map((k) => {
        const l = LOGOS[k];
        return (
          <a key={k} href={l.href} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-2 font-sans text-[12px] normal-case tracking-normal text-muted-foreground hover:text-foreground">
            <span>{l.text}</span>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={l.src} alt={l.alt} width={Math.round((LOGO_H * l.w) / l.h)} height={LOGO_H} loading="lazy" decoding="async" className="my-0.5 block shrink-0" style={{ height: LOGO_H, width: "auto" }} />
          </a>
        );
      })}
    </span>
  );
}

/** The guide's text form, for a figure outside a credited panel where a logo does not fit (a tooltip, the ticker, a table note). */
export function CgText({ className = "", children = "Powered by Coingecko API" }: { className?: string; children?: ReactNode }) {
  return (
    <a href={CG_URL} target="_blank" rel="noopener noreferrer" className={`underline-offset-2 hover:text-foreground hover:underline ${className}`}>
      {children}
    </a>
  );
}

/** Plain text of the credit for places that take no markup: API answers, CSV files, image alt text. */
export const CG_TEXT = "Powered by Coingecko API";
