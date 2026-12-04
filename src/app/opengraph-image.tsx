import { ImageResponse } from "next/og";
import * as f from "@/lib/format";
import { VERIFIED_AT, etfReceipt, headline } from "@/lib/home";

// Share card for the homepage: the same headline and fund receipt as the page. Images cannot read CSS variables, so colors are written out.
const BG = "#07080a";
const FG = "#d9dde3";
const MUTED = "#7f8794";
const ACCENT = "#ffb224";
const PAPER = "#f1eee6";
const INK = "#17191d";
const SOFT = "#5b6170";
const GREEN = "#3ddc97";
const GREEN_INK = "#0f8a55";
const AMBER_INK = "#b46a00";

export const alt = "SOL ETFs and ETPs: what each fund reports next to what sits at its addresses on Solana";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

export default function Image() {
  const r = etfReceipt();
  const [figure, rest] = headline(r);
  const shown = r.lines.slice(0, 9);
  const more = r.lines.length - shown.length;

  return new ImageResponse(
    (
      <div style={{ display: "flex", width: "100%", height: "100%", padding: 54, background: BG, color: FG, fontFamily: "sans-serif" }}>
        <div style={{ display: "flex", flexDirection: "column", width: 600, paddingRight: 40 }}>
          <div style={{ display: "flex", alignItems: "center", fontSize: 22, letterSpacing: 4 }}>
            <div style={{ display: "flex", background: ACCENT, color: BG, padding: "2px 10px", marginRight: 14, fontWeight: 700 }}>POT</div>
            PROOF OF TREASURY
          </div>
          <div style={{ display: "flex", fontSize: 104, fontWeight: 700, color: GREEN, marginTop: 56, letterSpacing: -3 }}>{figure}</div>
          <div style={{ display: "flex", fontSize: 36, lineHeight: 1.25, marginTop: 8 }}>{rest}</div>
          <div style={{ display: "flex", fontSize: 20, color: MUTED, marginTop: "auto" }}>
            {`Read on Solana at slot ${r.slot?.toLocaleString("en-US") ?? "--"}. Every line opens the fund's addresses.`}
          </div>
        </div>
        <div style={{ display: "flex", flexDirection: "column", width: 452, background: PAPER, color: INK, padding: "24px 30px" }}>
          <div style={{ display: "flex", justifyContent: "center", fontSize: 18, fontWeight: 700, letterSpacing: 4 }}>SOL FUNDS ON SOLANA</div>
          <div style={{ display: "flex", borderTop: `2px dashed ${INK}`, opacity: 0.35, marginTop: 14, marginBottom: 6 }} />
          {shown.map((l) => {
            const ok = l.coverage !== null && l.coverage >= VERIFIED_AT;
            return (
              <div key={l.id} style={{ display: "flex", justifyContent: "space-between", fontSize: 19, marginTop: 6 }}>
                <div style={{ display: "flex", fontWeight: 700 }}>{l.ticker}</div>
                <div style={{ display: "flex", color: l.coverage === null ? SOFT : ok ? GREEN_INK : AMBER_INK }}>{l.coverage === null ? "not yet attributed" : f.pct(l.coverage)}</div>
              </div>
            );
          })}
          {more > 0 ? <div style={{ display: "flex", fontSize: 15, color: SOFT, marginTop: 6 }}>{`+ ${more} more on the site`}</div> : null}
          <div
            style={{
              display: "flex",
              flexDirection: "column",
              alignItems: "center",
              alignSelf: "center",
              marginTop: "auto",
              border: `4px solid ${GREEN_INK}`,
              color: GREEN_INK,
              padding: "6px 16px",
              transform: "rotate(-6deg)",
            }}
          >
            <div style={{ display: "flex", fontSize: 26, fontWeight: 700, letterSpacing: 3 }}>VERIFIED</div>
            <div style={{ display: "flex", fontSize: 14, fontWeight: 700, letterSpacing: 2 }}>{`${r.verified} OF ${r.lines.length} FUNDS`}</div>
          </div>
        </div>
      </div>
    ),
    size,
  );
}
