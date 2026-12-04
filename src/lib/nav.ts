/** Top tabs. Every tab is also a command in the command line. */
export const SECTIONS = [
  { k: "F1", cmd: "LIVE", label: "Live", name: "Live: SOL funds proven on Solana, transfers as they happen", href: "/" },
  { k: "F2", cmd: "ETF", label: "ETFs", name: "ETFs: SOL funds checked on Solana", href: "/etfs" },
  { k: "F3", cmd: "TRSY", label: "Treasuries", name: "Treasury companies: mNAV, cost and stress test", href: "/treasuries" },
  { k: "F4", cmd: "STAKE", label: "Staking", name: "Staking: which validators the funds stake with, and who controls the keys", href: "/staking" },
] as const;

/** Extra mnemonics that only the command line knows. */
export const COMMANDS = [
  ...SECTIONS,
  { cmd: "FLOW", name: "Net flows by fund, last 30 days", href: "/#flows" },
  { cmd: "MNAV", name: "mNAV Lab: stress test treasury companies", href: "/treasuries" },
  { cmd: "SOLCO", name: "SOL treasury companies checked on Solana", href: "/treasuries#trsy" },
  { cmd: "GOV", name: "Government wallets checked on Bitcoin and Ethereum", href: "/treasuries#chains-governments" },
  { cmd: "METHOD", name: "Methodology and sources", href: "/methodology" },
] as const;
