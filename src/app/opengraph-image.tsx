import { ImageResponse } from "next/og";
import * as f from "@/lib/format";
import { OgCredit } from "@/lib/og-credit";
import { proofMap } from "@/lib/proof-map";
import type { Status } from "@/lib/status";

// Share card for the homepage: the headline figure next to the proof map. Theme colors are written out, images cannot read CSS variables.
const BG = "#07080a";
const FG = "#d9dde3";
const MUTED = "#7f8794";
const ACCENT = "#ffb224";
const TONE = {
  verified: { line: "#3ddc97", rgb: "61,220,151" },
  partial: { line: "#ffb224", rgb: "255,178,36" },
  above: { line: "#6cb6ff", rgb: "108,182,255" },
  none: { line: "#4c535e", rgb: "139,147,160" },
};

export const alt = "Crypto held by funds, companies and governments, traced on-chain";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

export default function Image() {
  const map = proofMap(1.15);
  const W = 560;
  const H = 522;
  const tone = (s: Status) => (s === "matches" ? TONE.verified : s === "above" ? TONE.above : s === "partial" || s === "not_found" ? TONE.partial : TONE.none);

  return new ImageResponse(
    (
      <div style={{ display: "flex", width: "100%", height: "100%", padding: 54, background: BG, color: FG, fontFamily: "sans-serif" }}>
        <div style={{ display: "flex", flexDirection: "column", width: 480, paddingRight: 32 }}>
          <div style={{ display: "flex", alignItems: "center", fontSize: 22, letterSpacing: 4, color: FG }}>
            <div style={{ display: "flex", background: ACCENT, color: BG, padding: "2px 10px", marginRight: 14, fontWeight: 700 }}>POT</div>
            PROOF OF TREASURY
          </div>
          <div style={{ display: "flex", fontSize: 21, color: MUTED, marginTop: 14 }}>SOL ETFs and treasury companies, checked on-chain.</div>
          <div style={{ display: "flex", fontSize: 92, fontWeight: 700, marginTop: 30, letterSpacing: -2 }}>{f.usd(map.usd)}</div>
          <div style={{ display: "flex", fontSize: 32, marginTop: 4 }}>in crypto, traced on-chain.</div>
          <div style={{ display: "flex", fontSize: 22, color: MUTED, marginTop: 18, lineHeight: 1.35 }}>
            {`${map.holders} funds, companies and governments, read on every chain each day.`}
          </div>
          <div style={{ display: "flex", alignItems: "baseline", marginTop: "auto" }}>
            <div style={{ display: "flex", fontSize: 46, fontWeight: 700, color: TONE.verified.line, whiteSpace: "nowrap" }}>{`${map.funds.verified} of ${map.funds.checked}`}</div>
            <div style={{ display: "flex", fontSize: 21, color: MUTED, marginLeft: 16, width: 240 }}>funds hold 98%+ of what they report</div>
          </div>
          <div style={{ display: "flex", marginTop: 18 }}>
            <OgCredit color={MUTED} />
          </div>
        </div>
        <div style={{ display: "flex", position: "relative", width: W, height: H }}>
          {map.tiles.map((t) => {
            const cov = t.kind === "government" ? null : t.coverage;
            const c = t.kind === "government" ? TONE.none : tone(t.status);
            const w = (t.w / 100) * W;
            const h = (t.h / 100) * H;
            return (
              <div
                key={t.id}
                style={{ display: "flex", position: "absolute", left: (t.x / 100) * W + 2, top: (t.y / 100) * H + 2, width: w - 4, height: h - 4, border: `2px solid ${c.line}`, background: BG, padding: 8, overflow: "hidden" }}
              >
                {cov !== null ? (
                  <div
                    style={{ display: "flex", position: "absolute", left: 0, right: 0, bottom: 0, height: `${Math.min(cov, 1) * 100}%`, borderTop: `2px solid ${c.line}`, backgroundImage: `linear-gradient(to bottom, rgba(${c.rgb},0.30), rgba(${c.rgb},0.05))` }}
                  />
                ) : null}
                {w > 70 && h > 34 ? <div style={{ display: "flex", fontSize: w > 160 && h > 90 ? 24 : 15, fontWeight: 700, color: c.line, background: BG, padding: "0 4px", marginLeft: -4 }}>{t.label}</div> : null}
              </div>
            );
          })}
          {map.rest ? (
            <div
              style={{ display: "flex", position: "absolute", left: (map.rest.x / 100) * W + 2, top: (map.rest.y / 100) * H + 2, width: (map.rest.w / 100) * W - 4, height: (map.rest.h / 100) * H - 4, border: `2px solid ${TONE.none.line}` }}
            />
          ) : null}
        </div>
      </div>
    ),
    size,
  );
}
