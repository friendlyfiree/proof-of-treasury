/** Top tabs (function-key bar). Every tab is also a command in the command line. */
export const SECTIONS = [
  { k: "F1", cmd: "HOME", label: "OVERVIEW", name: "Overview", href: "/" },
  { k: "F2", cmd: "TERM", label: "TERMINAL", name: "Terminal: every fund and company", href: "/terminal" },
  { k: "F3", cmd: "MNAV", label: "mNAV LAB", name: "mNAV Lab: stress test treasury companies", href: "/mnav" },
  { k: "F4", cmd: "FLOW", label: "FLOWS", name: "Flows: SOL moving in and out of funds", href: "/flows" },
  { k: "F5", cmd: "VALID", label: "VALIDATORS", name: "Validators and custody concentration", href: "/insights" },
  { k: "F6", cmd: "REPORT", label: "REPORT", name: "Weekly report", href: "/report" },
  { k: "F7", cmd: "PROFILE", label: "PROFILE", name: "Your profile: watchlist and your stake", href: "/profile" },
  { k: "F8", cmd: "PRO", label: "PRO", name: "Pro pass: pay with Solana Pay, download everything", href: "/pro" },
] as const;

/** Extra mnemonics that only the command line knows. */
export const COMMANDS = [
  ...SECTIONS,
  { cmd: "ETF", name: "ETFs and ETPs: disclosed vs on-chain", href: "/terminal#etf" },
  { cmd: "TRSY", name: "Treasury companies: holdings and cost", href: "/terminal#trsy" },
  { cmd: "METHOD", name: "Methodology and sources", href: "/methodology" },
] as const;
