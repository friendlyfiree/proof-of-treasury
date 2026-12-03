// Sign In With Solana message, shared by the browser (fallback for wallets without signIn) and the server check.

export type SiwsFields = { domain: string; address: string; statement: string; uri: string; nonce: string; issuedAt: string };

export const SIWS_STATEMENT = "Sign in to Proof of Treasury. This request costs nothing and does not move funds.";

export function siwsMessage(f: SiwsFields): string {
  return [
    `${f.domain} wants you to sign in with your Solana account:`,
    f.address,
    "",
    f.statement,
    "",
    `URI: ${f.uri}`,
    "Version: 1",
    "Chain ID: mainnet",
    `Nonce: ${f.nonce}`,
    `Issued At: ${f.issuedAt}`,
  ].join("\n");
}

/** Reads the fields the server checks. Works for our own text and for messages built by a wallet's signIn. */
export function parseSiws(text: string): { domain: string; address: string; nonce: string | null; issuedAt: string | null } | null {
  const lines = text.split("\n");
  const head = /^(\S+) wants you to sign in with your Solana account:$/.exec(lines[0] ?? "");
  if (!head || !lines[1]) return null;
  return {
    domain: head[1],
    address: lines[1].trim(),
    nonce: /^Nonce: (\S+)$/m.exec(text)?.[1] ?? null,
    issuedAt: /^Issued At: (\S+)$/m.exec(text)?.[1] ?? null,
  };
}
