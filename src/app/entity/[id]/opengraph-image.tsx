import { ImageResponse } from "next/og";
import ReceiptImage from "@/app/receipt/[id]/opengraph-image";
import { row, rows } from "@/lib/data";
import { chainHolder, chainHolderIds } from "@/lib/holder";
import * as f from "@/lib/format";
import { receiptIds } from "@/lib/receipt";

// Share card for each holder page. A holder with a proof receipt shares its receipt card;
// one with no attributed addresses yet says so plainly. Images cannot read CSS variables.
const BG = "#07080a";
const FG = "#d9dde3";
const MUTED = "#7f8794";
const ACCENT = "#ffb224";

export const alt = "What a holder reports next to what sits at its addresses on-chain";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";
export const dynamicParams = false;

export function generateStaticParams() {
  return [...new Set([...rows().map((r) => r.id), ...chainHolderIds()])].map((id) => ({ id }));
}

export default async function Image({ params }: { params: Promise<{ id: string }> }) {
  const id = (await params).id;
  if (receiptIds().includes(id)) return ReceiptImage({ params: Promise.resolve({ id }) });
  const r = row(id);
  const name = r?.name ?? chainHolder(id)?.name ?? "Proof of Treasury";
  const reported = r?.disclosed ? `${f.sol(r.disclosed.sol)} SOL` : null;

  return new ImageResponse(
    (
      <div style={{ display: "flex", flexDirection: "column", width: "100%", height: "100%", padding: 54, background: BG, color: FG, fontFamily: "sans-serif" }}>
        <div style={{ display: "flex", alignItems: "center", fontSize: 22, letterSpacing: 4 }}>
          <div style={{ display: "flex", background: ACCENT, color: BG, padding: "2px 10px", marginRight: 14, fontWeight: 700 }}>POT</div>
          PROOF OF TREASURY
        </div>
        <div style={{ display: "flex", fontSize: 54, fontWeight: 700, marginTop: 52, lineHeight: 1.1 }}>{r?.ticker ? `${r.ticker}  ${name}` : name}</div>
        {reported ? (
          <div style={{ display: "flex", flexDirection: "column" }}>
            <div style={{ display: "flex", fontSize: 110, fontWeight: 700, marginTop: 30, letterSpacing: -3 }}>{reported}</div>
            <div style={{ display: "flex", fontSize: 28, color: MUTED, marginTop: 4 }}>{`reported in filings, as of ${f.day(r?.disclosed?.as_of)}`}</div>
          </div>
        ) : null}
        <div style={{ display: "flex", fontSize: 28, marginTop: 34 }}>No addresses are attributed to it yet. Not a finding about the holder.</div>
        <div style={{ display: "flex", fontSize: 18, color: MUTED, marginTop: "auto" }}>{r?.kind === "company" ? "Company figures: Data by CoinGecko API" : "Every figure links to its source on the site."}</div>
      </div>
    ),
    size,
  );
}
