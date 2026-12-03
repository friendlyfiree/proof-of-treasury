// Issuer pages for ETFs and ETPs checked on Bitcoin and EVM chains (data/registry/btc, data/registry/evm).
// Key: "<entity_id>:<coingecko coin id>", the same key as data/etf/crosschain-manual.json.
export type EtpMethod = "21shares_api" | "bitwise_index" | "hashdex" | "ishares" | "virtune" | "3iq" | "digitalx" | "nxtassets" | "bitwise_eu" | "dda";
// data_url can list several product pages of one issuer: their holdings are added up (nxtAssets runs two Bitcoin products).
export type EtpSource = { key: string; symbol: string; method: EtpMethod; data_url: string | string[]; page_url: string };

export const ETP_SOURCES: EtpSource[] = [
  { key: "globalx-ebtc:bitcoin", symbol: "BTC", method: "21shares_api", data_url: "https://api.primary.21shares.com/api/product_details/EBTC", page_url: "https://www.globalxetfs.com.au/funds/ebtc/" },
  { key: "globalx-eeth:ethereum", symbol: "ETH", method: "21shares_api", data_url: "https://api.primary.21shares.com/api/product_details/EETH", page_url: "https://www.globalxetfs.com.au/funds/eeth/" },
  { key: "hashdex-nciq:bitcoin", symbol: "BTC", method: "hashdex", data_url: "https://www.hashdex-etfs.com/nciq", page_url: "https://www.hashdex-etfs.com/nciq" },
  { key: "hashdex-nciq:ethereum", symbol: "ETH", method: "hashdex", data_url: "https://www.hashdex-etfs.com/nciq", page_url: "https://www.hashdex-etfs.com/nciq" },
  { key: "bitwise-bitw:bitcoin", symbol: "BTC", method: "bitwise_index", data_url: "https://bitwiseinvestments.com/crypto-funds/bitw", page_url: "https://bitwiseinvestments.com/crypto-funds/bitw" },
  { key: "bitwise-bitw:ethereum", symbol: "ETH", method: "bitwise_index", data_url: "https://bitwiseinvestments.com/crypto-funds/bitw", page_url: "https://bitwiseinvestments.com/crypto-funds/bitw" },
  { key: "ishares-ib1t:bitcoin", symbol: "BTC", method: "ishares", data_url: "https://www.ishares.com/uk/individual/en/products/337088/ishares-bitcoin-etp-ib1t?switchLocale=y&siteEntryPassthrough=true", page_url: "https://www.ishares.com/uk/individual/en/products/337088/ishares-bitcoin-etp-ib1t" },
  { key: "virtune-virbtc:bitcoin", symbol: "BTC", method: "virtune", data_url: "https://www.virtune.com/en/product/bitcoin", page_url: "https://www.virtune.com/en/product/bitcoin" },
  { key: "3iq-qeth:ethereum", symbol: "ETH", method: "3iq", data_url: "https://www.3iq.io/our-funds/the-ether-fund", page_url: "https://www.3iq.io/our-funds/the-ether-fund" },
  { key: "3iq-ethq:ethereum", symbol: "ETH", method: "3iq", data_url: "https://www.3iq.io/our-funds/ether-staking-etf", page_url: "https://www.3iq.io/our-funds/ether-staking-etf" },
  { key: "digitalx-btxx:bitcoin", symbol: "BTC", method: "digitalx", data_url: "https://www.digitalx.com/bitcoin-etf", page_url: "https://www.digitalx.com/bitcoin-etf" },
  // DDA's product page fills "Notes Outstanding" from this endpoint by ISIN
  { key: "dda-bitcoin:bitcoin", symbol: "BTC", method: "dda", data_url: "https://6oynf94804.execute-api.eu-central-1.amazonaws.com/DE000A3GK2N1", page_url: "https://deutschedigitalassets.com/products/etp/xbti-dda-funds-physical-bitcoin-etp/" },
  { key: "nxtassets:bitcoin", symbol: "BTC", method: "nxtassets", data_url: ["https://nxtassets.com/asset/de000nxta018/", "https://nxtassets.com/asset/de000nxta042/"], page_url: "https://nxtassets.com/asset/de000nxta018/" },
  // SOL ETPs whose wallets are on Solana (data/registry/entities); fetch-etfs.ts picks these up by "<registry_id>:solana".
  { key: "3iq-solq:solana", symbol: "SOL", method: "3iq", data_url: "https://www.3iq.io/our-funds/3iq-solana-staking-etf", page_url: "https://www.3iq.io/our-funds/3iq-solana-staking-etf" },
  { key: "hashdex-nciq:solana", symbol: "SOL", method: "hashdex", data_url: "https://www.hashdex-etfs.com/nciq", page_url: "https://www.hashdex-etfs.com/nciq" },
  { key: "virtune:solana", symbol: "SOL", method: "virtune", data_url: "https://www.virtune.com/en/product/solana", page_url: "https://www.virtune.com/en/product/solana" },
  { key: "bitwise-bsol-eu:solana", symbol: "SOL", method: "bitwise_eu", data_url: "https://bitwiseinvestments.eu/products/bitwise-solana-staking-etp/", page_url: "https://bitwiseinvestments.eu/products/bitwise-solana-staking-etp/" },
  { key: "bitwise-esol:solana", symbol: "SOL", method: "bitwise_eu", data_url: "https://bitwiseinvestments.eu/products/bitwise-physical-solana-etp/", page_url: "https://bitwiseinvestments.eu/products/bitwise-physical-solana-etp/" },
  { key: "nxtassets:ethereum", symbol: "ETH", method: "nxtassets", data_url: "https://nxtassets.com/asset/de000nxta026/", page_url: "https://nxtassets.com/asset/de000nxta026/" },
];
