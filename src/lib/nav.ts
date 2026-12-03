/** Top tabs (function-key bar). Every tab is also a command in the command line. */
export const SECTIONS = [
  { k: "F1", cmd: "HOME", label: "OVERVIEW", name: "Overview", href: "/" },
  { k: "F2", cmd: "ETF", label: "ETFs", name: "ETFs: SOL funds checked on Solana", href: "/etfs" },
  { k: "F3", cmd: "TRSY", label: "TREASURIES", name: "Treasury companies: 20 coins, mNAV and stress test", href: "/treasuries" },
  { k: "F4", cmd: "FLOW", label: "FLOWS", name: "Flows: SOL moving in and out of funds", href: "/flows" },
  { k: "F5", cmd: "VALID", label: "VALIDATORS", name: "Validators and custody concentration", href: "/insights" },
  { k: "F6", cmd: "REPORT", label: "REPORT", name: "Weekly report", href: "/report" },
  { k: "F7", cmd: "PROFILE", label: "PROFILE", name: "Your profile: watchlist and your stake", href: "/profile" },
  { k: "F8", cmd: "PRO", label: "PRO", name: "Pro pass: pay with Solana Pay, download everything", href: "/pro" },
] as const;

/** Extra mnemonics that only the command line knows. */
export const COMMANDS = [
  ...SECTIONS,
  { cmd: "MNAV", name: "mNAV Lab: stress test treasury companies", href: "/treasuries" },
  { cmd: "SOLCO", name: "SOL treasury companies checked on Solana", href: "/treasuries#trsy" },
  { cmd: "LIVE", name: "Latest transfers of ETFs, treasury companies and governments, live", href: "/#live" },
  { cmd: "GOV", name: "Government wallets checked on Bitcoin and Ethereum", href: "/treasuries#chains-governments" },
  { cmd: "METHOD", name: "Methodology and sources", href: "/methodology" },
] as const;
