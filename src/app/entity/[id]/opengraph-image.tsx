import { ImageResponse } from "next/og";
import { row, rows } from "@/lib/data";
import { type ChainHolder, chainHolder, chainHolderIds } from "@/lib/holder";
import { coinLabel } from "@/lib/mnav";
import * as f from "@/lib/format";

// Share card for each entity. Images cannot read the site's CSS variables,
// so the neutral theme colors are written out here.
const BG = "#07080a";
const FG = "#d9dde3";
const MUTED = "#7f8794";
const BORDER = "#1e232a";
const TONE = { verified: "#3ddc97", partial: "#ffb224", none: "#8b93a0" };

export const alt = "Disclosed SOL compared with SOL seen on Solana";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";
export const dynamicParams = false;

export function generateStaticParams() {
  return [...new Set([...rows().map((r) => r.id), ...chainHolderIds()])].map((id) => ({ id }));
}

export default async function Image({ params }: { params: Promise<{ id: string }> }) {
  const id = (await params).id;
  const r = row(id);
  const h = r ? null : chainHolder(id);
  if (h) return holderImage(h);
  const level = r?.coverage === null || r?.coverage === undefined ? "none" : r.coverage >= 0.98 ? "verified" : "partial";
  const status =
    level === "verified" ? "Verified on-chain" : level === "partial" ? "Partly verified on-chain" : r?.onchain_sol ? "No disclosed figure yet" : "Not yet verified on-chain";

  const stat = (label: string, value: string) => (
    <div style={{ display: "flex", flexDirection: "column", flex: 1, padding: "28px 32px", border: `2px solid ${BORDER}`, borderRadius: 16 }}>
      <div style={{ fontSize: 26, color: MUTED }}>{label}</div>
      <div style={{ fontSize: 60, fontWeight: 700, marginTop: 8 }}>{value}</div>
    </div>
  );

  return new ImageResponse(
    (
      <div style={{ display: "flex", flexDirection: "column", width: "100%", height: "100%", padding: 64, background: BG, color: FG, fontFamily: "sans-serif" }}>
        <div style={{ display: "flex", justifyContent: "space-between", fontSize: 28, color: MUTED }}>
          <div>Proof of Treasury</div>
          <div>{r?.ticker ?? (r?.kind === "etf" ? "ETF" : "Company")}</div>
        </div>
        <div style={{ display: "flex", fontSize: 64, fontWeight: 700, marginTop: 40, lineHeight: 1.1 }}>{r?.name ?? "Unknown entity"}</div>
        <div style={{ display: "flex", alignItems: "center", marginTop: 20, fontSize: 32, color: TONE[level] }}>
          <div style={{ width: 18, height: 18, borderRadius: 9, background: TONE[level], marginRight: 14 }} />
          {status}
        </div>
        <div style={{ display: "flex", gap: 24, marginTop: "auto" }}>
          {stat("Disclosed SOL", f.sol(r?.disclosed?.sol))}
          {stat("On-chain SOL", f.sol(r?.onchain_sol))}
          {stat("Coverage", f.pct(r?.coverage))}
        </div>
      </div>
    ),
    size,
  );
}

/** Share card of a holder on Bitcoin and EVM chains. */
function holderImage(h: ChainHolder) {
  const level = h.coverage === null ? "none" : h.coverage >= 0.98 ? "verified" : "partial";
  const status = h.kind === "government" ? "Seized coins in custody" : level === "verified" ? "Verified on-chain" : level === "partial" ? "Partly verified on-chain" : "No disclosed figure yet";
  const top = h.coins[0];
  const stat = (label: string, value: string) => (
    <div style={{ display: "flex", flexDirection: "column", flex: 1, padding: "28px 32px", border: `2px solid ${BORDER}`, borderRadius: 16 }}>
      <div style={{ fontSize: 26, color: MUTED }}>{label}</div>
      <div style={{ fontSize: 60, fontWeight: 700, marginTop: 8 }}>{value}</div>
    </div>
  );
  return new ImageResponse(
    (
      <div style={{ display: "flex", flexDirection: "column", width: "100%", height: "100%", padding: 64, background: BG, color: FG, fontFamily: "sans-serif" }}>
        <div style={{ display: "flex", justifyContent: "space-between", fontSize: 28, color: MUTED }}>
          <div>Proof of Treasury</div>
          <div>{h.ticker ?? h.coins.map((r) => coinLabel(r.coin)).join(" ")}</div>
        </div>
        <div style={{ display: "flex", fontSize: 64, fontWeight: 700, marginTop: 40, lineHeight: 1.1 }}>{h.name}</div>
        <div style={{ display: "flex", alignItems: "center", marginTop: 20, fontSize: 32, color: TONE[level] }}>
          <div style={{ width: 18, height: 18, borderRadius: 9, background: TONE[level], marginRight: 14 }} />
          {status}
        </div>
        <div style={{ display: "flex", gap: 24, marginTop: "auto" }}>
          {stat("On-chain value", f.usd(h.usd))}
          {stat(`On-chain ${coinLabel(top.coin)}`, f.sol(top.onchain))}
          {stat("Coverage", h.kind === "government" ? "--" : f.pct(h.coverage))}
        </div>
      </div>
    ),
    size,
  );
}
