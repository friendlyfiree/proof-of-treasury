// CoinGecko attribution, as its attribution guide asks: next to the data, linked to the API page.
export const CG_URL = "https://www.coingecko.com/en/api?utm_source=proof-of-treasury&utm_medium=referral";

export function CgCredit({ className = "", upper = false }: { className?: string; upper?: boolean }) {
  return (
    <a href={CG_URL} target="_blank" rel="noopener noreferrer" className={`underline-offset-2 hover:text-foreground hover:underline ${className}`}>
      {upper ? "DATA PROVIDED BY COINGECKO" : "Data provided by CoinGecko"}
    </a>
  );
}
