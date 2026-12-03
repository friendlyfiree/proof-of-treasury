// SOL ETFs and ETPs in scope, and where each issuer publishes its daily holdings.
// "manual": the issuer page blocks automated requests, so values are copied by hand
// from the issuer page into data/etf/manual.json, with the date and page link.

export type EtfMethod = "21shares_api" | "bitwise_page" | "manual";

export type EtfSource = {
  ticker: string;
  name: string;
  issuer: string;
  listing: "US" | "CA" | "CH";
  page_url: string;
  method: EtfMethod;
  /** Machine-readable endpoint, when there is one. */
  data_url?: string;
};

export const ETF_SOURCES: EtfSource[] = [
  {
    ticker: "BSOL",
    name: "Bitwise Solana Staking ETF",
    issuer: "Bitwise",
    listing: "US",
    page_url: "https://www.bitwiseetfs.com/single-asset/bsol",
    method: "bitwise_page",
  },
  {
    ticker: "GSOL",
    name: "Grayscale Solana Staking ETF",
    issuer: "Grayscale",
    listing: "US",
    page_url: "https://etfs.grayscale.com/gsol",
    method: "manual",
  },
  {
    ticker: "MSOL",
    name: "Morgan Stanley Solana Trust",
    issuer: "Morgan Stanley",
    listing: "US",
    page_url: "https://www.morganstanley.com/im/en-us/individual-investor/products/etfs/digital-assets/morgan-stanley-solana-trust.html",
    method: "manual",
  },
  {
    ticker: "SOEZ",
    name: "Franklin Solana ETF",
    issuer: "Franklin Templeton",
    listing: "US",
    page_url: "https://www.franklintempleton.com/investments/options/exchange-traded-funds/products/47315/",
    method: "manual",
  },
  {
    ticker: "TSOL",
    name: "21Shares Solana ETF",
    issuer: "21Shares",
    listing: "US",
    page_url: "https://www.21shares.com/en-us/products-us/tsol",
    method: "21shares_api",
    data_url: "https://api.primary.21shares.com/api/product_details/TSOL",
  },
  {
    ticker: "ASOL",
    name: "21Shares Solana Staking ETP",
    issuer: "21Shares",
    listing: "CH",
    page_url: "https://www.21shares.com/en-eu/product/asol",
    method: "21shares_api",
    data_url: "https://api.primary.21shares.com/api/product_details/ASOL",
  },
  {
    ticker: "QSOL",
    name: "Invesco Galaxy Solana ETF",
    issuer: "Invesco",
    listing: "US",
    page_url: "https://www.invesco.com/us/en/financial-products/etfs/invesco-galaxy-solana-etf.html",
    method: "manual",
  },
  {
    ticker: "SOLQ",
    name: "3iQ Solana Staking ETF",
    issuer: "3iQ",
    listing: "CA",
    page_url: "https://3iq.io",
    method: "manual",
  },
  {
    ticker: "SOLL",
    name: "Purpose Solana ETF",
    issuer: "Purpose Investments",
    listing: "CA",
    page_url: "https://www.purposeinvest.com/funds/purpose-solana-etf",
    method: "manual",
  },
];
