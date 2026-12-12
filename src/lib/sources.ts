// Every data source the site reads, for sources mode (the X key): one entry per Coingecko endpoint, RPC method or other
// feed actually called in pipeline/ or src/, with its docs page. Elements name theirs in data-source="id id".
// Templates only: never a full request URL or a key.

export type SourceKind = "coingecko" | "solana-rpc" | "solana-ws" | "evm-rpc" | "avalanche" | "hyperliquid" | "esplora" | "issuer" | "registry" | "dbip" | "sosovalue" | "alphavantage";

export const KIND_LABEL: Record<SourceKind, string> = {
  coingecko: "Coingecko",
  "solana-rpc": "Solana RPC",
  "solana-ws": "Solana WebSocket",
  "evm-rpc": "EVM RPC",
  avalanche: "Avalanche P-Chain API",
  hyperliquid: "Hyperliquid API",
  esplora: "Esplora API",
  issuer: "Issuer file",
  registry: "Wallet registry",
  dbip: "DB-IP Lite",
  sosovalue: "SoSoValue API",
  alphavantage: "Alpha Vantage API",
};

type Source = { kind: SourceKind; path: string; docs: string; note: string };

const CG = (slug: string) => `https://docs.coingecko.com/reference/${slug}`;
const RPC = (method: string) => `https://solana.com/docs/rpc/http/${method.toLowerCase()}`;
const EVM = "https://ethereum.org/en/developers/docs/apis/json-rpc/";

export const SOURCES = {
  "cg-entities": { kind: "coingecko", path: "/entities/list", docs: CG("entities-list"), note: "Coingecko entity ids for companies and governments, twice a day" },
  "cg-treasury-coin": { kind: "coingecko", path: "/companies/public_treasury/{coin_id}", docs: CG("companies-public-treasury"), note: "reported holdings per company, twice a day" },
  "cg-treasury-entity": { kind: "coingecko", path: "/public_treasury/{entity_id}", docs: CG("public-treasury-entity"), note: "mNAV, shares and government figures, twice a day" },
  "cg-holding-chart": { kind: "coingecko", path: "/public_treasury/{entity_id}/{coin_id}/holding_chart", docs: CG("public-treasury-entity-chart"), note: "reported holdings over time, twice a day" },
  "cg-transactions": { kind: "coingecko", path: "/public_treasury/{entity_id}/transaction_history", docs: CG("public-treasury-transaction-history"), note: "every filing with its source, twice a day" },
  "cg-market-chart": { kind: "coingecko", path: "/coins/{id}/market_chart", docs: CG("coins-id-market-chart"), note: "daily prices since 2020, hourly for 30 days" },
  "cg-coins-markets": { kind: "coingecko", path: "/coins/markets", docs: CG("coins-markets"), note: "SOL circulating supply, and each lab coin's 24h and 7d change and 7-day line, twice a day" },
  "cg-wallet-transfers": { kind: "coingecko", path: "/onchain/networks/{network}/wallets/{address}/transfers", docs: CG("wallet-token-transfers"), note: "transfers of every attributed Solana wallet (30 days) and Arbitrum wallet (180 days), twice a day" },
  "cg-top-holders": { kind: "coingecko", path: "/onchain/networks/{network}/tokens/{address}/top_holders", docs: CG("top-token-holders-token-address"), note: "top 20 holders of each company's own liquid staking token, twice a day" },
  "cg-news": { kind: "coingecko", path: "/news", docs: CG("news"), note: "headlines about the SOL funds and about each holder, twice a day" },
  "cg-rwa": { kind: "coingecko", path: "/rwas/{id}", docs: CG("rwas-id"), note: "logo, tokens on chains and the on-chain price of tokenized shares, twice a day" },
  "cg-simple-price": { kind: "coingecko", path: "/simple/price", docs: CG("simple-price"), note: "live prices through the site's server, cached 60 s" },
  "cg-tokens-multi": { kind: "coingecko", path: "/onchain/networks/{network}/tokens/multi/{addresses}", docs: CG("tokens-data-contract-addresses"), note: "liquid staking token prices in SOL, cached 10 min" },
  "cg-wallet-balances": { kind: "coingecko", path: "/onchain/wallets/{address}/balances", docs: CG("wallet-token-balances"), note: "the wallet balance that counts, RPC as the check, twice a day" },

  "rpc-accounts": { kind: "solana-rpc", path: "getMultipleAccounts", docs: RPC("getMultipleAccounts"), note: "address kinds, stake accounts and the wallet check, twice a day" },
  "rpc-live": { kind: "solana-rpc", path: "getMultipleAccounts", docs: RPC("getMultipleAccounts"), note: "the SOL ETF monitor's live read, from your browser through the site's read-only proxy, every 5 minutes while the page is open" },
  "rpc-program-accounts": { kind: "solana-rpc", path: "getProgramAccounts", docs: RPC("getProgramAccounts"), note: "stake accounts by withdraw authority, validator info" },
  "rpc-token-accounts": { kind: "solana-rpc", path: "getTokenAccountsByOwner", docs: RPC("getTokenAccountsByOwner"), note: "liquid staking token check" },
  "rpc-signatures": { kind: "solana-rpc", path: "getSignaturesForAddress", docs: RPC("getSignaturesForAddress"), note: "new transactions, every few seconds on active addresses" },
  "rpc-transaction": { kind: "solana-rpc", path: "getTransaction", docs: RPC("getTransaction"), note: "parsed transfers, netted per holder" },
  "rpc-history": { kind: "solana-rpc", path: "getTransactionsForAddress", docs: "https://solana.com/docs/rpc", note: "full stake account history where the RPC offers it, else getSignaturesForAddress and getTransaction" },
  "rpc-vote-accounts": { kind: "solana-rpc", path: "getVoteAccounts", docs: RPC("getVoteAccounts"), note: "validators, stake and commission" },
  "rpc-cluster-nodes": { kind: "solana-rpc", path: "getClusterNodes", docs: RPC("getClusterNodes"), note: "validator node addresses" },
  "rpc-epoch": { kind: "solana-rpc", path: "getEpochInfo", docs: RPC("getEpochInfo"), note: "epoch and slot" },
  "rpc-rewards": { kind: "solana-rpc", path: "getInflationReward", docs: RPC("getInflationReward"), note: "staking income per stake account, each epoch" },
  "rpc-leaders": { kind: "solana-rpc", path: "getLeaderSchedule", docs: RPC("getLeaderSchedule"), note: "the funds' validators' leader slots" },
  "rpc-block-production": { kind: "solana-rpc", path: "getBlockProduction", docs: RPC("getBlockProduction"), note: "blocks produced and skipped" },
  "rpc-blocks": { kind: "solana-rpc", path: "getBlocks", docs: RPC("getBlocks"), note: "confirmed blocks, live" },
  "ws-slot": { kind: "solana-ws", path: "slotSubscribe", docs: "https://solana.com/docs/rpc/websocket/slotsubscribe", note: "live slot, getSlot over HTTP as fallback" },

  "evm-balance": { kind: "evm-rpc", path: "eth_getBalance, eth_call balanceOf", docs: EVM, note: "the check on Coingecko's EVM wallet balances, twice a day" },
  "avax-p-chain": { kind: "avalanche", path: "Glacier /p-chain/balances, platform.getCurrentValidators", docs: "https://build.avax.network/docs/rpcs/p-chain", note: "AVAX staked on the P-Chain, twice a day and live" },
  "evm-transfers": { kind: "evm-rpc", path: "Blockscout and Routescan transfer lists (Ethereum, Avalanche)", docs: "https://docs.blockscout.com/devs/apis/rpc", note: "EVM transfers, twice a day" },
  hyperliquid: { kind: "hyperliquid", path: "POST /info", docs: "https://hyperliquid.gitbook.io/hyperliquid-docs/for-developers/api/info-endpoint", note: "HYPE staked on HyperCore, twice a day" },
  esplora: { kind: "esplora", path: "/address/{address}", docs: "https://github.com/Blockstream/esplora/blob/master/API.md", note: "confirmed BTC balances and transfers, twice a day" },
  issuer: { kind: "issuer", path: "fund holdings and shares", docs: "/methodology#sources", note: "each issuer's own page or file, daily" },
  registry: { kind: "registry", path: "data/registry", docs: "https://github.com/friendlyfiree/proof-of-treasury/tree/main/data/registry", note: "attributed addresses with evidence, by the analyst" },
  dbip: { kind: "dbip", path: "IP to country", docs: "https://db-ip.com/db/lite.php", note: "node countries, CC BY 4.0" },
  "soso-etf": { kind: "sosovalue", path: "POST /openapi/v2/etf/currentEtfDataMetrics", docs: "https://sosovalue-1.gitbook.io/sosovalue-api-doc", note: "US SOL ETF net flows, net assets and premium to NAV, daily" },
  "av-quote": { kind: "alphavantage", path: "GLOBAL_QUOTE", docs: "https://www.alphavantage.co/documentation/#latestprice", note: "ETF closing share prices, end of day" },
} as const satisfies Record<string, Source>;

export type SourceId = keyof typeof SOURCES;

/** The value for a data-source attribute. */
export const dataSource = (...ids: (SourceId | SourceId[])[]) => [...new Set(ids.flat())].join(" ");

/** Label text: the kind in words and the endpoint template or method. */
export const sourceLabel = (id: SourceId) => `${KIND_LABEL[SOURCES[id].kind]}: ${SOURCES[id].path}`;

// Groups used on several pages.
/** On-chain SOL of a holder: Coingecko wallet balances, the RPC check, stake accounts and LST prices. */
export const SOL_ONCHAIN: SourceId[] = ["cg-wallet-balances", "rpc-accounts", "rpc-program-accounts", "rpc-token-accounts", "cg-tokens-multi"];
/** Bitcoin and EVM holdings. */
export const OTHER_CHAINS: SourceId[] = ["cg-wallet-balances", "evm-balance", "hyperliquid", "esplora"];

const ORDER: SourceKind[] = ["coingecko", "solana-rpc", "solana-ws", "evm-rpc", "avalanche", "hyperliquid", "esplora", "issuer", "registry", "dbip", "sosovalue", "alphavantage"];
/** Coingecko first, then Solana, then the rest, as the labels show them. */
export const byKind = (ids: SourceId[]) => [...ids].sort((a, b) => ORDER.indexOf(SOURCES[a].kind) - ORDER.indexOf(SOURCES[b].kind));
