import type { Metadata } from "next";
import { IBM_Plex_Mono, IBM_Plex_Sans } from "next/font/google";
import Link from "next/link";
import { CommandLine, type Entry } from "@/components/terminal/command-line";
import { FnNav } from "@/components/terminal/fn-nav";
import { KeyShortcuts } from "@/components/terminal/key-shortcuts";
import { HelpScreen } from "@/components/terminal/help-screen";
import { KeysChip } from "@/components/terminal/keys-chip";
import { SourcesButton, SourcesLayer } from "@/components/terminal/sources-mode";
import { TargetRing } from "@/components/terminal/target-ring";
import { TickerTape } from "@/components/terminal/ticker-tape";
import { holderCase } from "@/lib/cases";
import { Age } from "@/components/terminal/ago";
import { LiveSlot } from "@/components/terminal/live-slot";
import { StaleNotice } from "@/components/terminal/stale-notice";
import { chainRows, rows, secondReading, sources, terminalStats, transferCounts } from "@/lib/data";
import * as f from "@/lib/format";
import { COMMANDS, PANELS } from "@/lib/nav";
import { receiptIds } from "@/lib/receipt";
import "./globals.css";
import { PricePoller } from "@/components/terminal/live-total";
import { LogoLoader } from "@/components/logo-loader";
import { CgText } from "@/components/cg";
import { isProduction, livePrices } from "@/lib/server/env";

const mono = IBM_Plex_Mono({ subsets: ["latin"], weight: ["400", "500", "600"], variable: "--font-plex-mono", display: "swap" });
const sans = IBM_Plex_Sans({ subsets: ["latin"], weight: ["400", "500", "600"], variable: "--font-plex-sans", display: "swap" });

export const metadata: Metadata = {
  metadataBase: new URL("https://proof-of-treasury.vercel.app"),
  title: { default: "Proof of Treasury: SOL ETFs and treasury companies, checked on-chain", template: "%s | Proof of Treasury" },
  description:
    "SOL ETFs and treasury companies, checked on-chain. Funds, companies and governments say how much crypto they hold; Proof of Treasury reads it at their addresses and links every figure to its source.",
};

// Runs before paint: marks JS, so counters start hidden and then count up.
const HEAD_SCRIPT = `document.documentElement.dataset.js='1'`;

const utc = (iso: string | null) => (iso ? `${f.day(iso).toUpperCase()} ${iso.slice(11, 16)} UTC` : "--");

const LIVE_SITE = "https://proof-of-treasury.vercel.app";

/** Outside production (a local copy, a preview, the PR check), one neutral line with the time of the data it was built with. */
function SnapshotLine() {
  const times = sources().flatMap((s) => (s.at ? [Date.parse(s.at)] : []));
  if (!times.length) return null;
  const at = new Date(Math.max(...times)).toISOString();
  return (
    <p className="border-b border-border px-3 py-1.5 text-[12px] tracking-wider text-muted-foreground uppercase sm:px-4">
      Data snapshot from {f.day(at)}, {at.slice(11, 16)} UTC. The live site refreshes twice a day:{" "}
      <a href={LIVE_SITE} className="text-foreground normal-case underline-offset-2 hover:underline">
        proof-of-treasury.vercel.app
      </a>
    </p>
  );
}

export default function RootLayout({ children }: { children: React.ReactNode }) {
  const all = rows();
  const stats = terminalStats();
  const twice = secondReading()?.summary;
  const moves = transferCounts();
  const rcpt = new Set(receiptIds());

  const entries: Entry[] = [
    { key: "VERIFY", label: "VERIFY", name: "VERIFY <TICKER>: show the proof and re-check it live", href: "", fill: "VERIFY ", tag: "CMD" as const },
    { key: "WHY", label: "WHY", name: "WHY <TICKER>: why these addresses are its own", href: "", fill: "WHY ", tag: "CMD" as const },
    { key: "HELP", label: "HELP", name: "Every key and command", href: "", help: true, tag: "CMD" as const },
    ...[...COMMANDS, ...PANELS].map((s) => ({ key: s.cmd, label: s.cmd, name: s.name, href: s.href, tag: "CMD" as const })),
    ...all.map((r) => ({
      key: r.id,
      label: r.ticker ?? r.name.slice(0, 6).toUpperCase(),
      name: r.name,
      href: `/entity/${r.id}`,
      receipt: rcpt.has(r.id),
      why: !!holderCase(r.registry_id ?? r.id),
      tag: r.kind === "etf" ? ("ETF" as const) : ("TRSY" as const),
    })),
    // holders on Bitcoin and EVM chains that have no Solana row
    ...[...new Map(chainRows().rows.filter((c) => !all.some((r) => r.id === c.id)).map((c) => [c.id, c])).values()].map((c) => ({
      key: c.id,
      label: c.ticker ?? c.name.replace(/^the\s+/i, "").slice(0, 6).toUpperCase(),
      name: c.name,
      href: `/entity/${c.id}`,
      receipt: rcpt.has(c.id),
      why: !!holderCase(c.id),
      tag: c.kind === "etf" ? ("ETF" as const) : c.kind === "government" ? ("GOV" as const) : ("TRSY" as const),
    })),
  ];

  return (
    <html lang="en" className={`${mono.variable} ${sans.variable}`} suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: HEAD_SCRIPT }} />
      </head>
      <body className="min-h-screen overflow-x-clip font-mono text-[13px] antialiased">
          {livePrices() ? <PricePoller /> : null}
          <LogoLoader />
          <TargetRing />
          <KeyShortcuts />
          <HelpScreen />
          <SourcesLayer />
          <div className="z-40 bg-background lg:sticky lg:top-0">
            <TickerTape />
            <header className="flex flex-wrap items-center gap-x-4 gap-y-2 border-b border-border px-3 py-2 sm:px-4">
              <Link href="/" className="flex shrink-0 items-center gap-2.5">
                <span className="bg-accent px-1.5 text-[12px] font-semibold tracking-wider text-accent-foreground">POT</span>
                <span className="text-[12px] font-medium tracking-[0.18em]">PROOF OF TREASURY</span>
              </Link>
              <div className="order-last w-full md:order-none md:w-auto md:flex-1">
                <CommandLine entries={entries} />
              </div>
              <div className="ml-auto flex items-center gap-3 text-[12px] tracking-wider text-muted-foreground">
                <span className="flex items-center gap-1.5">
                  <span className="live-dot size-1.5 bg-positive" aria-hidden="true" />
                  <span className="text-foreground">SOLANA MAINNET</span>
                </span>
                <LiveSlot snapshot={stats.slot} />
                <SourcesButton />
              </div>
            </header>
            <FnNav sections={Object.fromEntries(entries.filter((e) => e.tag !== "CMD").map((e) => [e.key, e.tag === "ETF" ? "/etfs" : "/treasuries"]))} />
          </div>
          {isProduction() ? <StaleNotice sources={sources()} /> : <SnapshotLine />}
          <main className="mx-auto max-w-[1480px] px-3 py-4 sm:px-4">{children}</main>
          <footer className="border-t border-border bg-card text-[12px] tracking-wider text-muted-foreground">
            <div className="mx-auto flex max-w-[1480px] flex-wrap items-center gap-x-5 gap-y-1 px-3 py-2 sm:px-4">
              <CgText className="inline-flex min-h-6 items-center tracking-normal" />
              <span>ISSUER WEBSITES AND SOLANA MAINNET</span>
              <span className="tabular-nums" data-source="cg-treasury-coin cg-entities">
                TREASURY SNAPSHOT {utc(stats.treasury_at)}
                {stats.treasury_at && <Age t={Date.parse(stats.treasury_at)} />}
              </span>
              <span className="tabular-nums" data-source="rpc-accounts">
                CHAIN SNAPSHOT {utc(stats.onchain_at)}
                {stats.onchain_at && <Age t={Date.parse(stats.onchain_at)} />}
              </span>
              {twice?.read ? (
                <Link href="/methodology#read-twice" data-source="cg-wallet-balances rpc-accounts" className="inline-flex min-h-6 items-center tabular-nums hover:text-foreground">
                  {twice.read} SOLANA WALLETS FROM COINGECKO, RPC CHECK {twice.agree === twice.read ? "AGREES" : `DIFFERS ON ${twice.read - twice.agree}`}
                </Link>
              ) : null}
              {moves?.total ? (
                <Link href="/methodology#transfers" data-source="cg-wallet-transfers rpc-signatures" className="inline-flex min-h-6 items-center tabular-nums hover:text-foreground">
                  COINGECKO READ {moves.coingecko} OF {moves.total} TRANSFERS (LAST 30 DAYS)
                </Link>
              ) : null}
              <Link href="/methodology" className="ml-auto inline-flex min-h-6 items-center hover:text-foreground">
                METHODOLOGY
              </Link>
              <a href="https://github.com/friendlyfiree/proof-of-treasury" target="_blank" rel="noopener noreferrer" className="inline-flex min-h-6 items-center hover:text-foreground">
                SOURCE ON GITHUB
              </a>
              <KeysChip />
            </div>
          </footer>
      </body>
    </html>
  );
}
