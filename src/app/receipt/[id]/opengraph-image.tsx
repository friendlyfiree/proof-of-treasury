import { ImageResponse } from "next/og";
import { OgCredit } from "@/lib/og-credit";
import * as f from "@/lib/format";
import { matchedOn } from "@/lib/status";
import { type Verdict, receipt, receiptIds, zeroUnit } from "@/lib/receipt";

// Share card for a holdings proof. Images cannot read CSS variables, so colors are written out.
const BG = "#07080a";
const FG = "#d9dde3";
const MUTED = "#7f8794";
const ACCENT = "#ffb224";
const PAPER = "#0c0e11";
const INK = FG;
const TONE: Record<Verdict, { screen: string; ink: string; text: string }> = {
  matches: { screen: "#3ddc97", ink: "#0f8a55", text: "MATCHES DISCLOSURE" },
  partial: { screen: "#ffb224", ink: "#b46a00", text: "PARTLY FOUND" },
  above: { screen: "#6cb6ff", ink: "#1f6fbf", text: "ABOVE DISCLOSURE" },
  not_found: { screen: FG, ink: "#3b4350", text: "NOT YET FOUND" },
  not_attributed: { screen: FG, ink: "#3b4350", text: "NOT ATTRIBUTED YET" },
  zero: { screen: FG, ink: "#3b4350", text: "REPORTS 0" },
  no_figure: { screen: FG, ink: "#3b4350", text: "FOUND ON-CHAIN" },
  custody: { screen: FG, ink: "#3b4350", text: "HELD ON-CHAIN" },
};

export const alt = "Holdings proof: reported holdings next to what was found on-chain";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";
export const dynamicParams = false;

export function generateStaticParams() {
  return receiptIds().map((id) => ({ id }));
}

const Line = ({ l, v, bold = false }: { l: string; v: string; bold?: boolean }) => (
  <div style={{ display: "flex", justifyContent: "space-between", fontSize: bold ? 22 : 18, fontWeight: bold ? 700 : 400, marginTop: 6 }}>
    <div style={{ display: "flex" }}>{l}</div>
    <div style={{ display: "flex" }}>{v}</div>
  </div>
);

export default async function Image({ params }: { params: Promise<{ id: string }> }) {
  const r = receipt((await params).id);
  if (!r) return new ImageResponse(<div style={{ display: "flex", width: "100%", height: "100%", background: BG }} />, size);
  const tone = r.left_since ? { ...TONE.matches, text: matchedOn(r.left_since).toUpperCase() } : TONE[r.verdict];
  const dated = r.old_as_of ?? (r.left_since ? r.sections[0].disclosed?.as_of : null);
  const big = r.coverage !== null ? f.pct(r.coverage) : f.usd(r.usd);
  return new ImageResponse(
    (
      <div style={{ display: "flex", width: "100%", height: "100%", background: BG, color: FG, fontFamily: "sans-serif", padding: 54 }}>
        <div style={{ display: "flex", flexDirection: "column", width: 600, paddingRight: 40 }}>
          <div style={{ display: "flex", alignItems: "center", fontSize: 22, letterSpacing: 4 }}>
            <div style={{ display: "flex", background: ACCENT, color: BG, padding: "2px 10px", marginRight: 14, fontWeight: 700 }}>POT</div>
            HOLDINGS PROOF
          </div>
          <div style={{ display: "flex", fontSize: 46, fontWeight: 700, marginTop: 44, lineHeight: 1.1 }}>{r.name}</div>
          <div style={{ display: "flex", fontSize: 120, fontWeight: 700, color: tone.screen, marginTop: 26, letterSpacing: -3 }}>{big}</div>
          <div style={{ display: "flex", fontSize: 26, color: MUTED, marginTop: 4 }}>
            {r.coverage !== null ? (dated ? `of what it reported on ${f.day(dated)}, found on-chain` : "of what it reports, found on-chain") : `held at ${f.count(r.addresses, "address", "addresses")} we traced`}
          </div>
          <div style={{ display: "flex", flexDirection: "column", fontSize: 18, color: MUTED, marginTop: "auto" }}>
            <div style={{ display: "flex" }}>Every address on the receipt links to a public explorer.</div>
            {r.usd !== null ? (
              <div style={{ display: "flex", marginTop: 10 }}>
                <OgCredit color={MUTED} />
              </div>
            ) : null}
          </div>
        </div>
        <div style={{ display: "flex", flexDirection: "column", width: 452, background: PAPER, color: INK, padding: "26px 30px", position: "relative" }}>
          <div style={{ display: "flex", justifyContent: "center", fontSize: 18, fontWeight: 700, letterSpacing: 4 }}>PROOF OF TREASURY</div>
          <div style={{ display: "flex", justifyContent: "center", fontSize: 14, color: "#5b6170", marginTop: 4 }}>{`No. ${r.number}`}</div>
          <div style={{ display: "flex", borderTop: `2px dashed ${INK}`, opacity: 0.35, marginTop: 16, marginBottom: 10 }} />
          {r.sections.slice(0, 2).map((s) => (
            <div key={s.coin} style={{ display: "flex", flexDirection: "column", marginBottom: 12 }}>
              <div style={{ display: "flex", fontSize: 14, fontWeight: 700, letterSpacing: 3 }}>{`${s.unit} ON ${s.chain.toUpperCase()}`}</div>
              {s.disclosed ? <Line l="Reported" v={f.sol(s.disclosed.amount)} /> : null}
              <Line l="Found on-chain" v={f.sol(s.total)} />
            </div>
          ))}
          {r.sections.length > 2 ? <div style={{ display: "flex", fontSize: 15, color: "#5b6170" }}>{`+ ${r.sections.length - 2} more coins`}</div> : null}
          <div style={{ display: "flex", borderTop: `2px solid ${INK}`, opacity: 0.6, marginTop: 6, marginBottom: 4 }} />
          {r.coverage !== null ? <Line l="Coverage" v={f.pct(r.coverage)} bold /> : <Line l="Value on-chain" v={f.usd(r.usd)} bold />}
          <div
            style={{
              display: "flex",
              flexDirection: "column",
              alignItems: "center",
              alignSelf: "center",
              marginTop: "auto",
              border: `2px solid ${tone.screen}`,
              color: tone.screen,
              padding: "8px 16px",
            }}
          >
            <div style={{ display: "flex", fontSize: 26, fontWeight: 700, letterSpacing: 3 }}>{r.verdict === "zero" && zeroUnit(r) ? `${tone.text} ${zeroUnit(r)}` : tone.text}</div>
            <div style={{ display: "flex", fontSize: 14, fontWeight: 700, letterSpacing: 2 }}>{r.sections[0].read_at.toUpperCase()}</div>
            {r.old_as_of ? <div style={{ display: "flex", fontSize: 14, fontWeight: 700, letterSpacing: 2, color: ACCENT }}>{`AGAINST THE FIGURE OF ${f.day(r.old_as_of).toUpperCase()}`}</div> : null}
          </div>
        </div>
      </div>
    ),
    size,
  );
}
