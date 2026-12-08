/** Top tabs. Every tab is also a command in the command line. */
export const SECTIONS = [
  { k: "F1", cmd: "LIVE", label: "Live", name: "Live: SOL funds found on Solana, transfers as they happen", href: "/" },
  { k: "F2", cmd: "ETF", label: "ETFs", name: "ETFs: SOL funds checked on Solana", href: "/etfs" },
  { k: "F3", cmd: "TRSY", label: "Treasuries", name: "Treasury companies: checked at their addresses, mNAV and cushion", href: "/treasuries" },
  { k: "F4", cmd: "STAKE", label: "Staking", name: "Staking: which validators the funds stake with, and who controls the keys", href: "/staking" },
] as const;

/** Extra mnemonics that only the command line knows. */
export const COMMANDS = [
  ...SECTIONS,
  { cmd: "FLOW", name: "Net flows by fund, last 30 days", href: "/flows" },
  { cmd: "MNAV", name: "mNAV Lab: treasury companies if crypto moves", href: "/treasuries#lab" },
  { cmd: "SOLCO", name: "SOL treasury companies checked on Solana", href: "/treasuries#trsy" },
  { cmd: "GOV", name: "Government wallets checked on Bitcoin and Ethereum", href: "/treasuries#chains-governments" },
  { cmd: "METHOD", name: "Methodology and sources", href: "/methodology" },
] as const;

/**
 * Panel codes that open a page. Typed where its panel is, a code scrolls there and rings the panel; anywhere else it opens
 * this page at the panel. Codes only holder pages have, such as RISK or ADDR, work on those pages.
 */
export const PANELS = [
  { cmd: "FILE", name: "Latest filings", href: "/#file" },
  { cmd: "MON", name: "SOL ETF monitor", href: "/etfs#mon" },
  { cmd: "COST", name: "What the ETFs paid for their SOL", href: "/etfs#cost" },
  { cmd: "CUST", name: "Custody concentration", href: "/etfs#cust" },
  { cmd: "LAB", name: "mNAV Lab: treasury companies if crypto moves", href: "/treasuries#lab" },
  { cmd: "CUSH", name: "Cushion: how far each coin can fall before a company is below cost, or valued under its crypto", href: "/treasuries#cush" },
  { cmd: "STRS", name: "Cushion, by its old code", href: "/treasuries#cush" },
  { cmd: "BLK", name: "Blocks made by the funds' validators", href: "/staking#blk" },
  { cmd: "VAL", name: "Where the funds stake", href: "/staking#val" },
  { cmd: "RWD", name: "Staking income, last epoch", href: "/staking#rwd" },
  { cmd: "CTRL", name: "Staking and control per fund", href: "/staking#ctrl" },
  { cmd: "NET", name: "Net flows by fund", href: "/flows#net" },
  { cmd: "TAPE", name: "Latest fund transactions", href: "/flows#tape" },
] as const;

/** Old panel codes that still open their panel. */
export const PANEL_ALIASES: Record<string, string> = { STRS: "CUSH" };
