/** Terminal sections: function-key bar and command line mnemonics share this list. */
export const SECTIONS = [
  { k: "F1", cmd: "MON", label: "MONITOR", name: "Monitor: all funds and companies", href: "/" },
  { k: "F2", cmd: "ETF", label: "ETF", name: "ETFs and ETPs: disclosed vs on-chain", href: "/#etf" },
  { k: "F3", cmd: "TRSY", label: "TREASURY", name: "Treasury companies: holdings and cost", href: "/#trsy" },
  { k: "F4", cmd: "VALID", label: "VALIDATORS", name: "Validators and custody concentration", href: "/insights" },
  { k: "F5", cmd: "REPORT", label: "REPORT", name: "Weekly report", href: "/report" },
  { k: "F6", cmd: "METHOD", label: "METHOD", name: "Methodology and sources", href: "/methodology" },
  { k: "F7", cmd: "PROFILE", label: "PROFILE", name: "Your profile: watchlist and your stake", href: "/profile" },
] as const;
