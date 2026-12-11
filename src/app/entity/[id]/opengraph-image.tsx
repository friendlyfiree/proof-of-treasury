import { ImageResponse } from "next/og";
import { OgCredit } from "@/lib/og-credit";
import { largeMove, row, rows } from "@/lib/data";
import { type ChainHolder, chainHolder, chainHolderIds, publishedByHolder } from "@/lib/holder";
import { coinLabel } from "@/lib/mnav";
import * as f from "@/lib/format";
import { STATUS } from "@/lib/status";

// Share card for each entity. Images cannot read the site's CSS variables,
// so the neutral theme colors are written out here.
const BG = "#07080a";
const FG = "#d9dde3";
const MUTED = "#7f8794";
const BORDER = "#1e232a";
const TONE = { verified: "#3ddc97", link: "#6cb6ff", partial: "#ffb224", none: "#8b93a0" };
const ACCENT = "#ffb224";

/** The date of a disclosed figure more than a quarter old, as its own tag next to the result. */
const OldTag = ({ asOf }: { asOf: string | null }) =>
  asOf ? <div style={{ display: "flex", marginLeft: 20, padding: "2px 12px", border: `2px solid ${ACCENT}`, color: ACCENT, fontSize: 24, letterSpacing: 2 }}>{`FIGURE ${f.day(asOf).toUpperCase()}`}</div> : null;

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
  const s = r?.status ?? "no_figure";
  const level = STATUS[s].tone;
  const status = s === "zero" ? `${STATUS.zero.label} SOL` : STATUS[s].label;
  const oldAsOf = r?.old && r.disclosed ? r.disclosed.as_of : null;
  const moved = r?.registry_id ? largeMove(r.registry_id) : null;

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
          <OldTag asOf={oldAsOf} />
        </div>
        {moved ? <div style={{ display: "flex", marginTop: 12, fontSize: 28, color: MUTED }}>{`${f.sol(moved.sol)} SOL moved from its known wallets on ${f.day(moved.day)}`}</div> : null}
        <div style={{ display: "flex", gap: 24, marginTop: "auto" }}>
          {stat("Disclosed SOL", f.sol(r?.disclosed?.sol))}
          {stat("On-chain SOL", f.sol(r?.onchain_sol))}
          {stat("Coverage", f.pct(r?.coverage))}
        </div>
        {r?.kind === "company" ? (
          <div style={{ display: "flex", marginTop: 18 }}>
            <OgCredit color={MUTED} />
          </div>
        ) : null}
      </div>
    ),
    size,
  );
}

/** Share card of a holder on Bitcoin and EVM chains. */
function holderImage(h: ChainHolder) {
  const level = h.kind === "government" ? "none" : STATUS[h.status].tone;
  const status = h.kind === "government" ? (publishedByHolder(h) ? "Addresses it publishes" : "Seized coins in custody") : STATUS[h.status].label;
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
          <OldTag asOf={h.kind === "government" ? null : h.old_as_of} />
        </div>
        <div style={{ display: "flex", gap: 24, marginTop: "auto" }}>
          {stat("On-chain value", f.usd(h.usd))}
          {stat(`On-chain ${coinLabel(top.coin)}`, f.sol(top.onchain))}
          {stat("Coverage", h.kind === "government" ? "--" : f.pct(h.coverage))}
        </div>
        <div style={{ display: "flex", marginTop: 18 }}>
          <OgCredit color={MUTED} />
        </div>
      </div>
    ),
    size,
  );
}
