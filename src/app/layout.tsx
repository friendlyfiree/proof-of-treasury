import type { Metadata, Viewport } from "next";
import { Martian_Mono, Newsreader, Schibsted_Grotesk } from "next/font/google";
import Link from "next/link";
import { CgLogo } from "@/components/cg";
import { CommandLine, type Entry } from "@/components/terminal/command-line";
import { FnNav } from "@/components/terminal/fn-nav";
import { chainRows, rows, terminalStats } from "@/lib/data";
import * as f from "@/lib/format";
import { COMMANDS } from "@/lib/nav";
import { receiptIds } from "@/lib/receipt";
import "./globals.css";

// Headlines in an editorial serif, interface in a newsroom grotesk, every figure in a thermal-printer mono.
const news = Newsreader({ subsets: ["latin"], variable: "--font-news", display: "swap" });
const grotesk = Schibsted_Grotesk({ subsets: ["latin"], variable: "--font-grotesk", display: "swap" });
const martian = Martian_Mono({ subsets: ["latin"], axes: ["wdth"], variable: "--font-martian", display: "swap" });

export const metadata: Metadata = {
  metadataBase: new URL("https://proof-of-treasury.vercel.app"),
  title: { default: "Proof of Treasury: SOL funds checked on Solana", template: "%s | Proof of Treasury" },
  description: "ETFs and public companies report how much SOL they hold. Proof of Treasury finds it on Solana, address by address, and links every figure to its source.",
  openGraph: { siteName: "Proof of Treasury", type: "website" },
  twitter: { card: "summary_large_image" },
};

export const viewport: Viewport = { themeColor: "#08090b", colorScheme: "dark" };

// Runs before paint: lets counters start hidden and count up only when scripts run.
// data-js: scripts run; data-printed: the home receipt has printed once this session
const HEAD_SCRIPT = `var d=document.documentElement;d.dataset.js='1';try{if(sessionStorage.getItem('pot-printed'))d.dataset.printed='1'}catch(e){}`;

export default function RootLayout({ children }: { children: React.ReactNode }) {
  const all = rows();
  const stats = terminalStats();
  const rcpt = new Set(receiptIds());

  const entries: Entry[] = [
    { key: "VERIFY", label: "VERIFY", name: "VERIFY <TICKER>: print a proof receipt and re-check it live", href: "", fill: "VERIFY ", tag: "CMD" as const },
    ...COMMANDS.map((s) => ({ key: s.cmd, label: "k" in s ? `${s.k} ${s.cmd}` : s.cmd, name: s.name, href: s.href, tag: "CMD" as const })),
    ...all.map((r) => ({
      key: r.id,
      label: r.ticker ?? r.name.slice(0, 6).toUpperCase(),
      name: r.name,
      href: `/entity/${r.id}`,
      receipt: rcpt.has(r.id),
      tag: r.kind === "etf" ? ("ETF" as const) : ("TRSY" as const),
    })),
    // holders on Bitcoin and EVM chains that have no Solana row
    ...[...new Map(chainRows().rows.filter((c) => !all.some((r) => r.id === c.id)).map((c) => [c.id, c])).values()].map((c) => ({
      key: c.id,
      label: c.ticker ?? c.name.replace(/^the\s+/i, "").slice(0, 6).toUpperCase(),
      name: c.name,
      href: `/entity/${c.id}`,
      receipt: rcpt.has(c.id),
      tag: c.kind === "etf" ? ("ETF" as const) : c.kind === "government" ? ("GOV" as const) : ("TRSY" as const),
    })),
  ];

  return (
    <html lang="en-US" className={`${news.variable} ${grotesk.variable} ${martian.variable}`} suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: HEAD_SCRIPT }} />
      </head>
      <body className="min-h-screen overflow-x-clip font-sans text-sm antialiased">
        <a href="#main" className="sr-only focus:not-sr-only focus:absolute focus:top-3 focus:left-3 focus:z-50 focus:bg-accent focus:px-3 focus:py-2 focus:text-accent-foreground">
          Skip to content
        </a>
        <header className="z-40 border-b border-border bg-background lg:sticky lg:top-0">
          <div className="mx-auto flex h-14 max-w-[1400px] items-center gap-3 px-4 sm:gap-8 sm:px-6">
            <Link href="/" className="shrink-0 font-serif text-lg font-semibold tracking-tight">
              <span className="sm:hidden" aria-hidden="true">
                PoT
              </span>
              <span className="sr-only sm:not-sr-only">Proof of Treasury</span>
            </Link>
            <FnNav sections={Object.fromEntries(entries.filter((e) => e.tag !== "CMD").map((e) => [e.key, e.tag === "ETF" ? "/etfs" : "/treasuries"]))} />
            <div className="ml-auto hidden w-[320px] md:block">
              <CommandLine entries={entries} />
            </div>
          </div>
        </header>
        <main id="main" className="mx-auto max-w-[1400px] px-4 py-8 sm:px-6">
          {children}
        </main>
        <footer className="mt-16 border-t border-border text-xs text-muted-foreground">
          <div className="mx-auto grid max-w-[1400px] gap-6 px-4 py-8 sm:px-6 md:grid-cols-[1.4fr_1fr]">
            <div className="max-w-[62ch] space-y-2">
              <p className="font-serif text-base text-foreground">Built by an on-chain analyst who traces custody wallets.</p>
              <p>
                Issuer figures come from each fund&apos;s own page, company figures from filings via CoinGecko. Balances read on Solana mainnet at slot{" "}
                <span className="tabular-nums">{stats.slot?.toLocaleString("en-US") ?? "--"}</span>, {f.stamp(stats.onchain_at)}.
              </p>
              <p>Not financial advice. An address not yet attributed is not a missing coin.</p>
            </div>
            <div className="flex flex-col gap-3 md:items-end">
              <CgLogo />
              <nav aria-label="Footer" className="flex gap-5">
                <Link href="/methodology" className="underline-offset-4 hover:text-foreground hover:underline">
                  Methodology
                </Link>
                <a href="https://github.com/friendlyfiree/proof-of-treasury" target="_blank" rel="noopener noreferrer" className="underline-offset-4 hover:text-foreground hover:underline">
                  Source on GitHub
                </a>
              </nav>
            </div>
          </div>
        </footer>
      </body>
    </html>
  );
}
