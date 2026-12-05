// SOL ETFs and ETPs in scope, and where each issuer publishes its daily holdings.
// "manual": the issuer page blocks automated requests, so values are copied by hand
// from the issuer page into data/etf/manual.json, with the date and page link.
// "issuer_page": read by fetch-etps.ts (pipeline/lib/etp-sources.ts, key "<registry_id>:solana").

export type EtfMethod = "21shares_api" | "bitwise_page" | "manual" | "issuer_page";

export type EtfSource = {
  ticker: string;
  /** Entity id in data/registry/entities, null until its wallets are attributed. */
  registry_id: string | null;
  name: string;
  issuer: string;
  listing: "US" | "CA" | "CH" | "DE" | "SE";
  page_url: string;
  method: EtfMethod;
  /** Machine-readable endpoint, when there is one. */
  data_url?: string;
};

export const ETF_SOURCES: EtfSource[] = [
  {
    ticker: "BSOL",
    registry_id: "bitwise-bsol",
    name: "Bitwise Solana Staking ETF",
    issuer: "Bitwise",
    listing: "US",
    page_url: "https://www.bitwiseetfs.com/single-asset/bsol",
    method: "bitwise_page",
  },
  {
    ticker: "GSOL",
    registry_id: "grayscale-gsol",
    name: "Grayscale Solana Staking ETF",
    issuer: "Grayscale",
    listing: "US",
    page_url: "https://etfs.grayscale.com/gsol",
    method: "manual",
  },
  {
    ticker: "MSOL",
    registry_id: "morgan-stanley-msol",
    name: "Morgan Stanley Solana Trust",
    issuer: "Morgan Stanley",
    listing: "US",
    page_url: "https://www.morganstanley.com/im/en-us/individual-investor/products/etfs/digital-assets/morgan-stanley-solana-trust.html",
    method: "manual",
  },
  {
    ticker: "SOEZ",
    registry_id: "franklin-soez",
    name: "Franklin Solana ETF",
    issuer: "Franklin Templeton",
    listing: "US",
    page_url: "https://www.franklintempleton.com/investments/options/exchange-traded-funds/products/47315/",
    method: "manual",
  },
  {
    ticker: "TSOL",
    registry_id: "21shares-tsol",
    name: "21Shares Solana ETF",
    issuer: "21Shares",
    listing: "US",
    page_url: "https://www.21shares.com/en-us/products-us/tsol",
    method: "21shares_api",
    data_url: "https://api.primary.21shares.com/api/product_details/TSOL",
  },
  {
    ticker: "ASOL",
    registry_id: "21shares-asol",
    name: "21Shares Solana Staking ETP",
    issuer: "21Shares",
    listing: "CH",
    page_url: "https://www.21shares.com/en-eu/product/asol",
    method: "21shares_api",
    data_url: "https://api.primary.21shares.com/api/product_details/ASOL",
  },
  {
    ticker: "QSOL",
    registry_id: "invesco-qsol",
    name: "Invesco Galaxy Solana ETF",
    issuer: "Invesco",
    listing: "US",
    page_url: "https://www.invesco.com/us/en/financial-products/etfs/invesco-galaxy-solana-etf.html",
    method: "manual",
  },
  {
    ticker: "SOLQ",
    registry_id: "3iq-solq",
    name: "3iQ Solana Staking ETF",
    issuer: "3iQ",
    listing: "CA",
    page_url: "https://www.3iq.io/our-funds/3iq-solana-staking-etf",
    method: "issuer_page",
  },
  {
    ticker: "SOLL",
    registry_id: "purpose-soll",
    name: "Purpose Solana ETF",
    issuer: "Purpose Investments",
    listing: "CA",
    page_url: "https://www.purposeinvest.com/funds/purpose-solana-etf",
    method: "manual",
  },
  {
    ticker: "NCIQ",
    registry_id: "hashdex-nciq",
    name: "Hashdex Nasdaq CME Crypto Index ETF",
    issuer: "Hashdex",
    listing: "US",
    page_url: "https://www.hashdex-etfs.com/nciq",
    method: "issuer_page",
  },
  {
    ticker: "VIRSOL",
    registry_id: "virtune",
    name: "Virtune Staked Solana ETP",
    issuer: "Virtune",
    listing: "SE",
    page_url: "https://www.virtune.com/en/product/solana",
    method: "issuer_page",
  },
  {
    ticker: "BSOL.DE",
    registry_id: "bitwise-bsol-eu",
    name: "Bitwise Solana Staking ETP",
    issuer: "Bitwise",
    listing: "DE",
    page_url: "https://bitwiseinvestments.eu/products/bitwise-solana-staking-etp/",
    method: "issuer_page",
  },
  {
    ticker: "ESOL",
    registry_id: "bitwise-esol",
    name: "Bitwise Physical Solana ETP",
    issuer: "Bitwise",
    listing: "DE",
    page_url: "https://bitwiseinvestments.eu/products/bitwise-physical-solana-etp/",
    method: "issuer_page",
  },
  {
    ticker: "FSOL",
    registry_id: "fidelity-fsol",
    name: "Fidelity Solana Fund",
    issuer: "Fidelity",
    listing: "US",
    // the fund publishes no daily SOL count; its quarterly 10-Q lists the SOL held
    page_url: "https://www.sec.gov/Archives/edgar/data/2063380/000119312526460394/fsol-20260930.htm",
    method: "manual",
  },
  {
    ticker: "VSOL",
    registry_id: "vaneck-vsol",
    name: "VanEck Solana ETF",
    issuer: "VanEck",
    listing: "US",
    page_url: "https://www.vaneck.com/us/en/investments/solana-etf-vsol/holdings/",
    method: "manual",
  },
  {
    ticker: "SSK",
    registry_id: "rex-osprey-ssk",
    name: "REX-Osprey SOL + Staking ETF",
    issuer: "REX-Osprey",
    listing: "US",
    page_url: "https://www.rexshares.com/ssk/",
    method: "manual",
  },
];
