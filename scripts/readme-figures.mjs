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
const fl = need(x.flows, "flows");
const st = need(x.staking, "staking");
const en = need(x.entry, "entry prices");
const list = (xs) => (xs.length > 1 ? `${xs.slice(0, -1).join(", ")} and ${xs.at(-1)}` : `${xs[0] ?? ""}`);
// a small number that opens a sentence is written out
const WORDS = "Zero One Two Three Four Five Six Seven Eight Nine Ten Eleven Twelve Thirteen Fourteen Fifteen Sixteen Seventeen Eighteen Nineteen Twenty".split(" ");
const opens = (n) => WORDS[Number(n)] ?? n;

// a fund whose last figure is older than the site's daily reads: what its addresses held then, and what left since
const late = x.etfs.short.filter((s) => s.then);
const open = x.etfs.short.filter((s) => !s.then);

const problem = `The ${p.funds} SOL ETFs and ETPs traced here say they hold ${need(p.fund_sol, "fund SOL")} SOL, and ${need(p.companies, "companies")} public companies another ${need(p.company_sol, "company SOL")}: **${need(p.share_with_etfs, "share of SOL")} of all circulating SOL** (${need(p.as_of, "date")}), and by October the US funds alone had taken in a net $1.58B ([The Block](https://www.theblock.co/news/markets/2026-10-10-ether-etfs-extend-outflow-streak-to-nine-days-as-solana-funds-snap-record-14-week-inflow-run-418215)). Each figure is a number on a web page or in a filing, and hard to check:

- Addresses are rarely published. Strategy, the largest treasury company, calls publishing them "a bad idea" ([The Block](https://www.theblock.co/post/355811/strategy-saylor-onchain-proof-of-reserves-bad-idea-security-threats-lack-of-liabilities)). Bitwise, the first US bitcoin ETF issuer to share one ([CoinDesk](https://www.coindesk.com/markets/2024/01/24/bitwise-becomes-first-spot-bitcoin-etf-provider-to-provide-wallet-address)), later took its list of nearly 90 down for an accounting firm's confirmation ([CoinDesk](https://www.coindesk.com/business/2025/07/15/bitwise-adds-proof-of-reserves-for-bitcoin-ether-etfs)). All ${p.funds} SOL funds here had to be traced.
- The figures age. For half of the ${p.companies} companies, Coingecko's newest recorded purchase or sale is at least ${need(p.half_days, "record age")} days old.${late.length ? ` ${late[0].issuer}'s fund page gives no SOL count; the last is in a filing for ${late[0].figure_of}, and ${late[0].then.left} SOL net has left its addresses since.` : ""}
- ${opens(need(p.by_hand, "hand-copied funds"))} of the ${p.funds} funds' figures are copied by hand, because their pages turn scripts away or the figure is only in a filing.
- Daily flows arrive as posts on X, in dollars and for the US funds only. [Farside's table](https://farside.co.uk/sol/) has seven funds.`;

const untraced = (x.etfs.short ?? []).filter((f) => !f.then).map((f) => f.ticker);
const flowFunds = untraced.length && fl.funds < x.etfs.funds ? `${fl.funds} ETFs (all but ${list(untraced)}, not fully traced yet)` : `${fl.funds} ETFs`;
const intro = `Treasury trackers repeat the figures that holders disclose. This site checks those figures against the chain, at addresses we traced ourselves, for ${x.etfs.funds} SOL ETFs as well as the companies. Of the ${need(x.etfs.reported, "reported ETF SOL")} SOL that the ETFs report, ${need(x.etfs.found, "found ETF SOL")} sits at those addresses, each published with its evidence and the date it entered git. Coingecko's API supplies the companies' reported holdings, the SOL price on the day each lot arrived and a first balance reading of every Solana and EVM wallet it covers, and RPC nodes check each reading.`;
const flows = `One button on the home page opens the SOL that went into and out of ${flowFunds} over 24 hours, 7 days or 30 days, read from their addresses. ${opens(fl.funds - fl.abroad)} trade in the US; the other ${WORDS[fl.abroad].toLowerCase()} are listed in Canada, Germany, Sweden and Switzerland, so the usual US tables leave them out.`;

const verify = `Type \`verify etfs\` or press the button on the home page: your browser re-reads all ${need(x.etfs.accounts, "accounts")} accounts of the ${x.etfs.checked} SOL ETFs and stamps each fund whose total matches our latest read. Every other holder has the same button on its page.`;

const readings = `Coingecko's wallet API and a Solana node each read the ${need(x.twice?.wallets, "wallets read twice")} wallets and ${need(x.twice?.stake, "stake accounts read twice")} stake accounts of every traced Solana holder, and they agree on ${x.twice.agree} of ${x.twice.read}. Your browser can read the ${x.etfs.accounts} that belong to the ETFs again, live from Solana.`;

const rows = [
  [`**${x.total.usd}** traced to ${x.total.addresses} addresses`, `${x.total.holders} funds, companies and governments on nine chains.`, `[Home](${SITE}/)`],
  [
    `**${x.etfs.found} SOL** at the ETFs' addresses, against ${x.etfs.reported} reported`,
    [
      `${x.etfs.verified} of ${x.etfs.checked} funds hold 98% or more of their figure.`,
      ...late.map((s) => `${s.ticker} reads ${s.coverage}: its figure is from ${s.figure_of}, and its addresses held ${s.then.coverage} of it on ${s.then.on}.`),
      ...(open.length ? [`${list(open.map((s) => `${s.ticker} (${s.coverage})`))} ${open.length === 1 ? "is" : "are"} not fully traced yet.`] : []),
    ].join(" "),
    `[ETFs](${SITE}/etfs)`,
  ],
  [`**${fl.net} SOL** net in 7 days`, `${flowFunds}: ${fl.in} SOL in, ${fl.out} out (${fl.net_usd}). Largest: ${list(fl.largest.map((l) => `${l.ticker} ${l.net}`))}.`, `[Flow card](${SITE}/flows/7d)`],
  [`The ETFs' SOL arrived when SOL cost **${en.times} times** its latest price`, `An estimated ${en.avg} a SOL against ${en.sol_now}: ${en.paper} on paper, over the ${en.dated_sol} SOL whose arrival is dated. Each lot is dated on-chain and priced at Coingecko's SOL price on its day, which can differ from what was paid.`, `[Entry prices](${SITE}/etfs#cost)`],
  [`**${x.mnav.below_one} of ${x.mnav.with_mnav}** treasury companies trade below their crypto`, `mNAV under 1 on Coingecko, counting the companies of every coin, not only SOL.`, `[mNAV Lab](${SITE}/treasuries), [Cushion](${SITE}/treasuries#cush)`],
  [`Three validators hold **${st.top3}** of the funds' and companies' stake`, `Funds and companies stake ${st.sol} SOL with ${st.validators} validators, ${st.unnamed} with ones that publish no name.`, `[Staking](${SITE}/staking)`],
];
const data = `The data in this repository, as of ${need(x.read_at.snapshot, "snapshot time")}: Solana slot ${need(x.read_at.slot, "slot")}, Coingecko prices of ${need(x.read_at.prices, "price time").replace(/^.*, /, "")}. \`npm start\` shows these figures; the live site reads everything twice a day, so the links show newer ones.

| Finding | Behind it | Live |
| --- | --- | --- |
${rows.map((r) => `| ${r.join(" | ")} |`).join("\n")}`;

const file = new URL("../README.md", import.meta.url);
const before = readFileSync(file, "utf8");
let after = before;
for (const [name, text] of Object.entries({ intro, problem, flows, verify, data, readings })) {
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
