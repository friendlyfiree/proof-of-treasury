// Shared by the logo pipeline and the site: which issuer a fund belongs to, and which flag a government gets.

/** Fund issuers, matched on the fund name in this order, with the site their logo is read from. */
export const ISSUERS: { key: string; match: RegExp; site: string }[] = [
  { key: "globalx", match: /global x/i, site: "https://www.globalxetfs.com.au" },
  { key: "21shares", match: /21shares/i, site: "https://www.21shares.com" },
  { key: "bitwise", match: /bitwise/i, site: "https://bitwiseinvestments.com" },
  { key: "grayscale", match: /grayscale/i, site: "https://www.grayscale.com" },
  { key: "3iq", match: /3iq/i, site: "https://www.3iq.io" },
  { key: "amundi", match: /amundi/i, site: "https://www.amundi.com" },
  { key: "coinshares", match: /coinshares/i, site: "https://coinshares.com" },
  { key: "dda", match: /\bDDA\b|iconic/i, site: "https://www.deutschedigitalassets.com" },
  { key: "digitalx", match: /digitalx/i, site: "https://www.digitalx.com" },
  { key: "fidelity", match: /fidelity/i, site: "https://www.fidelity.com" },
  { key: "franklin", match: /franklin/i, site: "https://www.franklintempleton.com" },
  { key: "hashdex", match: /hashdex/i, site: "https://www.hashdex.com" },
  { key: "invesco", match: /invesco/i, site: "https://www.invesco.com" },
  { key: "ishares", match: /ishares/i, site: "https://www.ishares.com" },
  { key: "monochrome", match: /monochrome/i, site: "https://www.monochrome.au" },
  { key: "morgan-stanley", match: /morgan stanley/i, site: "https://www.morganstanley.com" },
  { key: "nxtassets", match: /nxtassets/i, site: "https://nxtassets.com" },
  { key: "purpose", match: /purpose/i, site: "https://www.purposeinvest.com" },
  { key: "rex-osprey", match: /rex-osprey/i, site: "https://www.rexshares.com" },
  { key: "vaneck", match: /vaneck/i, site: "https://www.vaneck.com" },
  { key: "virtune", match: /virtune/i, site: "https://www.virtune.com" },
  { key: "xtrackers", match: /xtrackers/i, site: "https://www.dws.com" },
];

export const issuerOf = (name: string) => ISSUERS.find((b) => b.match.test(name))?.key ?? null;

/** Where each SOL fund is listed (ISO 3166-1 alpha-2, lower case), by registry id: its flag next to the fund's name. */
export const LISTED_IN: Record<string, string> = {
  "bitwise-bsol": "us",
  "fidelity-fsol": "us",
  "grayscale-gsol": "us",
  "morgan-stanley-msol": "us",
  "rex-osprey-ssk": "us",
  "vaneck-vsol": "us",
  "hashdex-nciq": "us",
  "franklin-soez": "us",
  "21shares-tsol": "us",
  "invesco-qsol": "us",
  "21shares-asol": "ch",
  "bitwise-esol": "de",
  "bitwise-bsol-eu": "de",
  "3iq-solq": "ca",
  "purpose-soll": "ca",
  virtune: "se",
};

/** Country codes (ISO 3166-1 alpha-2) of each government we read, by registry or Coingecko id. Two codes for a joint seizure. */
export const GOV_FLAGS: Record<string, string[]> = {
  "us-government": ["us"],
  "united-states": ["us"],
  "taiwan-moj": ["tw"],
  "czech-moj": ["cz"],
  "finnish-customs": ["fi"],
  finland: ["fi"],
  "agrasc-france": ["fr"],
  "operation-olympia": ["ch", "de"],
  "german-government": ["de"],
  germany: ["de"],
  "roswell-new-mexico": ["us"],
  // the other governments Coingecko lists
  "el-salvador": ["sv"],
  bhutan: ["bt"],
  bulgaria: ["bg"],
  china: ["cn"],
  "north-korea": ["kp"],
  texas: ["us"],
  "united-arab-emirates": ["ae"],
  "united-kingdom": ["gb"],
  venezuela: ["ve"],
};

export const flagKey = (codes: string[]) => `flag-${codes.join("-")}`;
export const issuerKey = (key: string) => `issuer-${key}`;
