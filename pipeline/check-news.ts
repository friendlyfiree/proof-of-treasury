// Checks the headline rules (src/lib/news.ts) on real titles from Coingecko's /news, and that the alias file and the
// stored news file read. Exits 1 on the first wrong answer.
import { existsSync } from "node:fs";
import { type Alias, type Aliases, aboutSolanaFunds, namesHolder } from "../src/lib/news.ts";
import { readJson } from "./lib/io.ts";

const aliases = readJson<Aliases>("data/registry/news-aliases.json");
if (!aliases?.holders || !aliases.coins.includes("solana")) {
  console.log("news-aliases.json is missing, or does not read solana");
  process.exit(1);
}

// Strategy has no holder page; its aliases here test the weak-name rule.
const strategy: Alias = { strong: ["MicroStrategy", "Saylor"], tickers: ["MSTR"], weak: [{ word: "Strategy", needs: ["Bitcoin", "BTC"] }] };
const forward = aliases.holders["forward-industries"];
const msol = aliases.holders["morgan-stanley-msol"];

const cases: [string, boolean, boolean][] = [
  ["Forward Industries Chairman Kyle Samani sells 157,542 $SOL ($9.73M) via FalconX", namesHolder("Forward Industries Chairman Kyle Samani sells 157,542 $SOL ($9.73M) via FalconX", forward), true],
  ["Strategy faces $47.25 billion loss if Bitcoin falls to $20,000", namesHolder("Strategy faces $47.25 billion loss if Bitcoin falls to $20,000", strategy), true],
  ["Michael Saylor outlines Bitcoin's quantum security strategy as price slides below $42,000", namesHolder("Michael Saylor outlines Bitcoin's quantum security strategy as price slides below $42,000", strategy), true],
  ["lowercase strategy alone", namesHolder("A new strategy for bitcoin treasuries", strategy), false],
  ["Strategy without a bitcoin word", namesHolder("Strategy hires a new CFO", strategy), false],
  ["Marinade mSOL is not Morgan Stanley", namesHolder("Marinade's mSOL and MSOL yields climb", msol), false],
  ["MSOL with Morgan Stanley", namesHolder("Morgan Stanley's MSOL adds staking", msol), true],
  ["ETF page: ETF and Solana", aboutSolanaFunds("Solana ETF inflows top $100M", aliases), true],
  ["ETF page: issuer with Solana", aboutSolanaFunds("Fidelity files to add staking to its Solana fund", aliases), true],
  ["ETF page: a SOL fund ticker", aboutSolanaFunds("GSOL sees record volume", aliases), true],
  ["issuer and Solana, not about a fund", aboutSolanaFunds("Fidelity adds LINK, AAVE, UNI to crypto platform, SBI launches Solana venture", aliases), false],
  ["ETF page: a bitcoin ETF", aboutSolanaFunds("Bitcoin ETF outflows continue", aliases), false],
  ["ETF page: SOL ETFs, in the plural", aboutSolanaFunds("US spot SOL ETFs record total net inflow of $6.7985 million in a single day", aliases), true],
  ["ETF page: Solana funds", aboutSolanaFunds("Bitcoin and Ether spot ETFs log inflows while Solana funds see outflows", aliases), true],
  ["ETF page: a list of coins before ETFs", aboutSolanaFunds("Solana, XRP ETFs see inflows as bitcoin slips", aliases), true],
  ["ETF page: ETFs and Solana in different parts", aboutSolanaFunds("Bitcoin ETFs Bleed, Ethereum, Solana, XRP Ride $40 Billion RWA Boom: Main Crypto News This Morning", aliases), false],
  ["no ticker inside a word", namesHolder("UPXIA token surges", aliases.holders.upexi), false],
];

let bad = 0;
for (const [label, got, want] of cases) {
  if (got !== want) {
    bad++;
    console.log(`wrong: "${label}" gave ${got}, expected ${want}`);
  }
}
const stored = existsSync("data/coingecko/news.json") ? readJson<{ items: unknown[] }>("data/coingecko/news.json") : null;
console.log(`${cases.length - bad} of ${cases.length} headline checks pass; ${Object.keys(aliases.holders).length} holders with aliases; ${stored ? `${stored.items.length} stored headlines` : "no stored headlines yet"}.`);
if (bad) process.exit(1);
