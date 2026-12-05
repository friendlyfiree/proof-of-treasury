import type { ReactNode } from "react";

// CoinGecko attribution, as its attribution guide asks: next to the data, linked to the API page,
// with the official logo from the CoinGecko Brand Kit (unmodified) where it fits.
export const CG_URL = "https://www.coingecko.com/en/api?utm_source=proof-of-treasury&utm_medium=referral";

export function CgCredit({ className = "", upper = false }: { className?: string; upper?: boolean }) {
  return (
    <a href={CG_URL} target="_blank" rel="noopener noreferrer" className={`underline-offset-2 hover:text-foreground hover:underline ${className}`}>
      {upper ? "DATA PROVIDED BY COINGECKO" : "Data provided by CoinGecko"}
    </a>
  );
}

/** On-chain data read through the CoinGecko API, credited the way the guide asks for on-chain data. */
export function CgApi({ className = "", children = "Powered by CoinGecko API" }: { className?: string; children?: ReactNode }) {
  return (
    <a href={CG_URL} target="_blank" rel="noopener noreferrer" className={`underline-offset-2 hover:text-foreground hover:underline ${className}`}>
      {children}
    </a>
  );
}

/** "Data powered by" next to the official CoinGecko logo, linked. */
export function CgLogo({ className = "", height = 14 }: { className?: string; height?: number }) {
  return (
    <a href={CG_URL} target="_blank" rel="noopener noreferrer" className={`inline-flex items-center gap-2 font-sans hover:text-foreground ${className}`}>
      <span>Data powered by</span>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src="/brand/coingecko-lockup.svg" alt="CoinGecko" height={height} width={Math.round((height * 1000) / 219)} style={{ height, width: "auto" }} />
    </a>
  );
}
