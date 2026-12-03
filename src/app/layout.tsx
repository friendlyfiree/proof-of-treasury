import type { Metadata } from "next";
import { IBM_Plex_Mono, IBM_Plex_Sans } from "next/font/google";
import Link from "next/link";
import { Boot } from "@/components/terminal/boot";
import { CommandLine, type Entry } from "@/components/terminal/command-line";
import { FnNav } from "@/components/terminal/fn-nav";
import { TickerTape } from "@/components/terminal/ticker-tape";
import { coverageLevel } from "@/components/ui";
import { ConnectButton } from "@/components/wallet/connect-button";
import { Providers } from "@/components/wallet/providers";
import { rows, terminalStats } from "@/lib/data";
import * as f from "@/lib/format";
import { SECTIONS } from "@/lib/nav";
import "./globals.css";

const mono = IBM_Plex_Mono({ subsets: ["latin"], weight: ["400", "500", "600"], variable: "--font-plex-mono", display: "swap" });
const sans = IBM_Plex_Sans({ subsets: ["latin"], weight: ["400", "500", "600"], variable: "--font-plex-sans", display: "swap" });

export const metadata: Metadata = {
  metadataBase: new URL("https://proof-of-treasury.vercel.app"),
  title: { default: "Proof of Treasury", template: "%s | Proof of Treasury" },
  description:
    "Public companies and ETFs say how much SOL they hold. Proof of Treasury shows how much of it can be seen on Solana right now, with every number linked to its source.",
};

// Returning visitors in the same tab session skip the boot sequence.
const BOOT_SCRIPT = `try{var s=sessionStorage;if(s.getItem('pot-boot'))document.documentElement.dataset.booted='1';else s.setItem('pot-boot','1')}catch(e){document.documentElement.dataset.booted='1'}`;

const utc = (iso: string | null) => (iso ? `${f.day(iso).toUpperCase()} ${iso.slice(11, 16)} UTC` : "--");

export default function RootLayout({ children }: { children: React.ReactNode }) {
  const all = rows();
  const stats = terminalStats();
  const withBoth = all.filter((r) => r.disclosed && r.onchain_sol !== null);
  const verified = withBoth.filter((r) => coverageLevel(r.coverage) === "verified").length;

  const entries: Entry[] = [
    ...SECTIONS.map((s) => ({ key: s.cmd, label: s.cmd, name: s.name, href: s.href, tag: "CMD" as const })),
    ...all.map((r) => ({
      key: r.id,
      label: r.ticker ?? r.name.slice(0, 6).toUpperCase(),
      name: r.name,
      href: `/entity/${r.id}`,
      tag: r.kind === "etf" ? ("ETF" as const) : ("TRSY" as const),
    })),
  ];

  const boot = [
    { text: "CONNECTING SOLANA MAINNET", value: stats.slot ? `SLOT ${stats.slot.toLocaleString("en-US")}` : "OK" },
    { text: "COINGECKO PUBLIC TREASURY API", value: `${stats.companies} COMPANIES` },
    { text: "ISSUER DISCLOSURES", value: `${stats.funds} FUNDS` },
    { text: "RESOLVING CUSTODY ACCOUNTS", value: `${stats.wallets} WALLETS, ${stats.stake_accounts} STAKE` },
    { text: "VERIFYING DISCLOSED VS ON-CHAIN", value: `${verified} OF ${withBoth.length} AT 98%+` },
  ];

  return (
    <html lang="en" className={`${mono.variable} ${sans.variable}`} suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: BOOT_SCRIPT }} />
        <style>{`html[data-booted] .boot{display:none}@media (prefers-reduced-motion: reduce){.boot{display:none}}`}</style>
      </head>
      <body className="min-h-screen font-mono text-[13px] antialiased">
        <Boot lines={boot} />
        <Providers>
          <div className="z-40 bg-background lg:sticky lg:top-0">
            <TickerTape />
            <header className="flex flex-wrap items-center gap-x-4 gap-y-2 border-b border-border px-3 py-2 sm:px-4">
              <Link href="/" className="flex shrink-0 items-center gap-2.5" aria-label="Proof of Treasury, home">
                <span className="bg-accent px-1.5 text-[12px] font-semibold tracking-wider text-accent-foreground">POT</span>
                <span className="text-[12px] font-medium tracking-[0.18em]">PROOF OF TREASURY</span>
              </Link>
              <div className="order-last w-full md:order-none md:w-auto md:flex-1">
                <CommandLine entries={entries} />
              </div>
              <div className="ml-auto flex items-center gap-3 text-[10px] tracking-wider text-muted-foreground">
                <span className="flex items-center gap-1.5">
                  <span className="live-dot size-1.5 bg-positive" aria-hidden="true" />
                  <span className="text-foreground">SOLANA MAINNET</span>
                </span>
                <span className="hidden tabular-nums xl:inline">SLOT {stats.slot?.toLocaleString("en-US") ?? "--"}</span>
                <ConnectButton />
              </div>
            </header>
            <FnNav />
          </div>
          <main className="mx-auto max-w-[1480px] px-3 py-4 sm:px-4">{children}</main>
          <footer className="border-t border-border bg-card text-[10px] tracking-wider text-muted-foreground">
            <div className="mx-auto flex max-w-[1480px] flex-wrap items-center gap-x-5 gap-y-1 px-3 py-2 sm:px-4">
              <span>
                DATA BY{" "}
                <a href="https://www.coingecko.com/en/api" target="_blank" rel="noopener noreferrer" className="text-accent hover:underline">
                  COINGECKO API
                </a>
                , ISSUER WEBSITES AND SOLANA MAINNET
              </span>
              <span className="tabular-nums">TREASURY SNAPSHOT {utc(stats.treasury_at)}</span>
              <span className="tabular-nums">CHAIN SNAPSHOT {utc(stats.onchain_at)}</span>
              <a href="https://github.com/friendlyfiree/proof-of-treasury" target="_blank" rel="noopener noreferrer" className="ml-auto hover:text-foreground">
                SOURCE ON GITHUB
              </a>
            </div>
          </footer>
        </Providers>
      </body>
    </html>
  );
}
