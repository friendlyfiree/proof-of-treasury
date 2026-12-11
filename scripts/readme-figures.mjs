// npm run readme
//
// Fills the figures in README.md from /figures.json of a built site, so the README says what the data in this repository
// says, in the number formats of the pages. Run after `npm run build`: it starts the built site on a spare port (or reads
// BASE=http://... if given). Only the text between the <!-- figures:... --> markers changes.
// With --check it changes nothing and fails when the README's figures differ from the data.

import { spawn } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const PORT = 3101;
const SITE = "https://proof-of-treasury.vercel.app";

let server = null;
let base = process.env.BASE?.replace(/\/$/, "");
if (!base) {
  base = `http://localhost:${PORT}`;
  server = spawn(process.execPath, [require.resolve("next/dist/bin/next"), "start", "-p", String(PORT)], { stdio: "ignore" });
  for (let i = 0; ; i++) {
    const ok = await fetch(`${base}/figures.json`).then((r) => r.ok).catch(() => false);
    if (ok) break;
    if (i > 60) {
      server.kill();
      throw new Error("next start did not answer; run npm run build first");
    }
    await new Promise((r) => setTimeout(r, 500));
  }
}
const x = await fetch(`${base}/figures.json`).then((r) => r.json());
server?.kill();

// a figure the data does not have stops the run, so the README never prints an empty or made-up value
const need = (v, what) => {
  if (v === null || v === undefined || v === "" || v === "--") throw new Error(`no ${what} in /figures.json`);
  return v;
};
const p = x.problem;
const fl = x.flows;
const st = x.staking;

const problem = `ETFs and public companies now hold **${need(p.share_with_etfs, "share of SOL")} of all circulating SOL**: ${need(p.companies, "companies")} companies report ${need(p.company_sol, "company SOL")} SOL (Coingecko) and ${p.funds} ETFs and ETPs report ${p.fund_sol} SOL (issuer pages), as of ${need(p.as_of, "date")}. The US spot SOL ETFs alone had taken in a net $1.58B by October 2026 ([The Block](https://www.theblock.co/news/markets/2026-10-10-ether-etfs-extend-outflow-streak-to-nine-days-as-solana-funds-snap-record-14-week-inflow-run-418215)).

Every one of those figures is a number on a page, and checking it is hard:

- **Many cannot even be read automatically.** For ${p.by_hand} of the ${p.funds} SOL funds the issuer's page blocks automated reads, so the figure has to be copied by hand.
- **Reports are far apart.** For half of the ${p.companies} SOL treasury companies, the newest purchase or sale on Coingecko's record is ${need(p.half_days, "record age")} days old or more. Until the next report, that record is all the public has, and regulators have looked into trading around these companies' purchase announcements ([The Block](https://www.theblock.co/post/372480/sec-finra-examine-trading-patterns-dats)).
- **The chain moves first.** A fund's SOL moves on Solana when it creates or redeems shares; the issuer publishes its holdings the next day.
- **The addresses are not published.** Two weeks after the US spot bitcoin ETFs launched, Bitwise became the first of ten issuers to share its wallet address ([CoinDesk](https://www.coindesk.com/markets/2024/01/24/bitwise-becomes-first-spot-bitcoin-etf-provider-to-provide-wallet-address)), and few SOL funds publish theirs. One issuer now reconciles its on-chain holdings with its shares every day ([CoinDesk](https://www.coindesk.com/business/2025/07/15/bitwise-adds-proof-of-reserves-for-bitcoin-ether-etfs)); for most funds nobody does this in public, so investors, analysts and journalists take the number on trust.`;

const moves = fl && Number(fl.coingecko_seen) > 0 ? ` Coingecko's on-chain wallet transfers report ${fl.coingecko_seen} of these moves too, ${fl.all_same ? "all with the same SOL" : `${fl.coingecko_same} of them with the same SOL`}.` : "";
const rows = [
  [`Crypto at the addresses we traced`, `${x.total.usd} held by ${x.total.holders} funds, companies and governments at ${x.total.addresses} addresses, on Solana and the other chains they use.`, `[Home](${SITE}/)`],
  [`SOL the ETFs report, found on Solana`, `${x.etfs.found} of the ${x.etfs.reported} SOL that ${x.etfs.funds} SOL ETFs and ETPs report sits at their addresses; ${x.etfs.verified} of the ${x.etfs.checked} funds hold 98% or more. A fund under that is not fully attributed yet, which is not a finding about the fund.`, `[ETFs](${SITE}/etfs)`],
  ...(fl ? [[`SOL in and out of the ETFs`, `In the 7 days to ${fl.to}, ${fl.funds} SOL ETFs took in ${fl.in} SOL and paid out ${fl.out} SOL on Solana: ${fl.net} SOL net (${fl.net_usd} at the SOL price of each move).${moves}`, `[Flow card](${SITE}/flows/7d)`]] : []),
  ...(x.entry ? [[`What the ETFs paid for their SOL`, `${x.entry.avg} per SOL on average, against ${x.entry.sol_now} at this snapshot: ${x.entry.dated_sol} SOL, each lot dated on-chain and priced at that day's Coingecko price.`, `[Entry prices](${SITE}/etfs#cost)`]] : []),
  [`Treasury companies valued below their crypto`, `${x.mnav.below_one} of the ${x.mnav.with_mnav} companies with an mNAV on Coingecko (mNAV under 1).`, `[mNAV Lab](${SITE}/treasuries?coin=all)`],
  ...(st ? [[`Where the funds stake`, `Funds and companies stake ${st.sol} SOL with ${st.validators} validators; the top 3 hold ${st.top3} of it, and ${st.unnamed} sits with validators that publish no name.${st.epoch ? ` In epoch ${st.epoch} the SOL ETFs' stake earned ${st.etf_earned} SOL.` : ""}`, `[Staking](${SITE}/staking)`]] : []),
];
const data = `Read from the data in this repository, the snapshot of ${need(x.read_at.snapshot, "snapshot time")}: on-chain balances at Solana slot ${need(x.read_at.slot, "slot")} (${need(x.read_at.onchain, "read time")}), at Coingecko prices of ${need(x.read_at.prices, "price time")}. \`npm start\` shows these same figures. The live site reads everything again twice a day, so its figures move on; the last column opens each one as it is today. Every address comes from our own on-chain research, with its evidence on the holder's page; none was taken from an explorer or a label provider.

| Finding | In this snapshot | Today |
| --- | --- | --- |
${rows.map((r) => `| ${r.join(" | ")} |`).join("\n")}`;

const file = new URL("../README.md", import.meta.url);
const before = readFileSync(file, "utf8");
let after = before;
for (const [name, text] of [["problem", problem], ["data", data]]) {
  const re = new RegExp(`(<!-- figures:${name} -->\\n)[\\s\\S]*?(\\n<!-- /figures:${name} -->)`);
  if (!re.test(after)) throw new Error(`README.md has no <!-- figures:${name} --> block`);
  after = after.replace(re, (_, a, b) => `${a}${text}${b}`);
}
if ([8211, 8212].some((c) => after.includes(String.fromCharCode(c)))) throw new Error("a dash character slipped into the README");

if (process.argv.includes("--check")) {
  if (after !== before) {
    console.log("README figures differ from the data: run npm run readme");
    process.exit(1);
  }
  console.log("README figures match the data");
} else if (after === before) {
  console.log("README figures already match the data");
} else {
  writeFileSync(file, after);
  console.log(`README figures filled from the data of ${x.read_at.onchain}`);
}
