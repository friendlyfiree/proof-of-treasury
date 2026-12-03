import type { Metadata } from "next";
import Link from "next/link";
import "./globals.css";

export const metadata: Metadata = {
  metadataBase: new URL("https://proof-of-treasury.vercel.app"),
  title: { default: "Proof of Treasury", template: "%s | Proof of Treasury" },
  description:
    "Public companies and ETFs say how much SOL they hold. Proof of Treasury shows how much of it can be seen on Solana right now, with every number linked to its source.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body className="min-h-screen font-sans antialiased">
        <header className="border-b border-border">
          <nav className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-4 py-3">
            <Link href="/" className="font-semibold tracking-tight">
              Proof of Treasury
            </Link>
            <div className="flex items-center gap-4">
              <Link href="/insights" className="text-sm text-muted-foreground hover:text-foreground">
                Insights
              </Link>
              <Link href="/report" className="text-sm text-muted-foreground hover:text-foreground">
                Weekly report
              </Link>
              <Link href="/methodology" className="text-sm text-muted-foreground hover:text-foreground">
                Methodology
              </Link>
            </div>
          </nav>
        </header>
        <main className="mx-auto max-w-6xl px-4 py-8">{children}</main>
        <footer className="border-t border-border">
          <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-2 px-4 py-6 text-sm text-muted-foreground">
            <p>
              Data by{" "}
              <a href="https://www.coingecko.com/en/api" className="text-link underline-offset-2 hover:underline">
                CoinGecko API
              </a>
              , issuer websites and Solana mainnet.
            </p>
            <a href="https://github.com/friendlyfiree/proof-of-treasury" className="hover:text-foreground">
              Source on GitHub
            </a>
          </div>
        </footer>
      </body>
    </html>
  );
}
