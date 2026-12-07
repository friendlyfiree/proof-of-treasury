import { readFileSync } from "node:fs";
import { join } from "node:path";

// The Coingecko credit for share images, built at build time: "Data powered by" and the official Coingecko API logo
// (the Brand Kit file for dark backgrounds, unmodified). If the file cannot be read, the guide's text form stands in.
let logo: string | null = null;
try {
  logo = `data:image/svg+xml;base64,${readFileSync(join(process.cwd(), "public/brand/coingecko-api-lockup-dark.svg")).toString("base64")}`;
} catch {
  logo = null;
}

export function OgCredit({ color, size = 18 }: { color: string; size?: number }) {
  const h = Math.round(size * 1.35);
  if (!logo) return <div style={{ display: "flex", fontSize: size, color }}>Powered by Coingecko API</div>;
  return (
    <div style={{ display: "flex", alignItems: "center", fontSize: size, color }}>
      <div style={{ display: "flex", marginRight: 12 }}>Data powered by</div>
      {/* eslint-disable-next-line @next/next/no-img-element, jsx-a11y/alt-text */}
      <img src={logo} width={Math.round((h * 1000) / 182)} height={h} />
    </div>
  );
}
