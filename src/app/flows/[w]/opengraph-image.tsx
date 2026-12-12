import { ImageResponse } from "next/og";
import { FLOW_WINDOWS, type FlowWindow, WINDOW_LABEL, flowCard } from "@/lib/flow-card";
import * as f from "@/lib/format";
import { OgCredit } from "@/lib/og-credit";

// The flow card as a PNG: the share image of /flows/{window} and the card's download. Images cannot read CSS variables,
// so the theme colors are written out.
const BG = "#07080a";
const CARD = "#0c0e11";
const FG = "#d9dde3";
const MUTED = "#7f8794";
const BORDER = "#1e232a";
const ACCENT = "#ffb224";
const UP = "#3ddc97";
const DOWN = "#ff5d5d";

export const alt = "SOL that went into and out of the SOL ETFs, read on Solana";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";
export const dynamicParams = false;

export function generateStaticParams() {
  return FLOW_WINDOWS.map((w) => ({ w }));
}

const SPAN: Record<FlowWindow, string> = { "24h": "24 hours", "7d": "7 days", "30d": "30 days" };
const signed = (n: number) => {
  const r = Math.round(n);
  return r === 0 ? "0" : `${r > 0 ? "+" : "-"}${f.num(Math.abs(r))}`;
};
const color = (n: number) => (Math.round(n) > 0 ? UP : Math.round(n) < 0 ? DOWN : MUTED);

export default async function Image({ params }: { params: Promise<{ w: string }> }) {
  const raw = (await params).w;
  const w: FlowWindow = (FLOW_WINDOWS as readonly string[]).includes(raw) ? (raw as FlowWindow) : "7d";
  const d = flowCard();
  if (!d) return new ImageResponse(<div style={{ display: "flex", width: "100%", height: "100%", background: BG }} />, size);
  const t = d.total[w];
  const funds = [...d.funds].sort((a, b) => b.w[w].net - a.w[w].net || b.sol - a.sol);
  const max = Math.max(1, ...funds.map((x) => Math.abs(x.w[w].net)));
  // SOL in above the line and out below it, on one scale, as on the card
  const PLOT = 84;
  const [topIn, topOut] = [Math.max(0, ...t.ins), Math.max(0, ...t.outs)];
  const px = (v: number) => (v ? Math.max(2, (v / Math.max(1, topIn + topOut)) * PLOT) : 0);
  const short = (iso: string) => f.day(iso).replace(/ \d{4}$/, "");
  // the list, its head and the total share the height of the card
  const rowH = Math.min(34, Math.floor(460 / funds.length));
  const usd = Math.abs(t.usd) < 0.5 ? "$0" : `${t.usd > 0 ? "+" : ""}${f.usd(t.usd)}`;

  return new ImageResponse(
    (
      <div style={{ display: "flex", width: "100%", height: "100%", background: BG, padding: 22, fontFamily: "sans-serif", color: FG }}>
        <div style={{ display: "flex", width: "100%", height: "100%", background: CARD, border: `1px solid #2b313a`, padding: "26px 30px" }}>
          <div style={{ display: "flex", flexDirection: "column", width: 470, paddingRight: 30, borderRight: `1px solid ${BORDER}` }}>
            <div style={{ display: "flex", alignItems: "center", fontSize: 17, letterSpacing: 4, color: MUTED }}>
              <div style={{ display: "flex", background: ACCENT, color: BG, padding: "1px 8px", marginRight: 12, fontWeight: 700 }}>POT</div>
              FLOW CARD
            </div>
            <div style={{ display: "flex", fontSize: 28, marginTop: 16, lineHeight: 1.15 }}>SOL in and out of {d.funds.length} SOL ETFs</div>
            <div style={{ display: "flex", fontSize: 17, color: MUTED, marginTop: 8 }}>
              {SPAN[w]} to {f.day(t.to)}, {t.to.slice(11, 16)} UTC, read on Solana
            </div>
            <div style={{ display: "flex", fontSize: 16, letterSpacing: 3, color: MUTED, marginTop: 30 }}>NET {WINDOW_LABEL[w]}</div>
            <div style={{ display: "flex", alignItems: "baseline", marginTop: 4 }}>
              <div style={{ display: "flex", fontSize: 76, fontWeight: 700, letterSpacing: -2, color: color(t.net) }}>{signed(t.net)}</div>
              <div style={{ display: "flex", fontSize: 24, color: MUTED, marginLeft: 12 }}>SOL</div>
            </div>
            <div style={{ display: "flex", fontSize: 20, marginTop: 4 }}>{usd} at the SOL price of each move</div>
            <div style={{ display: "flex", fontSize: 17, color: MUTED, marginTop: 10 }}>
              <div style={{ display: "flex", color: UP }}>+{f.num(Math.round(t.in))} in</div>
              <div style={{ display: "flex", margin: "0 10px" }}>/</div>
              <div style={{ display: "flex", color: DOWN }}>-{f.num(Math.round(t.out))} out</div>
              <div style={{ display: "flex", marginLeft: 10 }}>{f.count(t.moves, "move")}</div>
            </div>
            <div style={{ display: "flex", height: PLOT + 1, marginTop: 20 }}>
              {t.ins.map((v, i) => (
                <div key={i} style={{ display: "flex", flexDirection: "column", flex: 1, marginRight: 2 }}>
                  <div style={{ display: "flex", height: px(topIn), alignItems: "flex-end" }}>{v ? <div style={{ display: "flex", width: "100%", height: px(v), background: UP }} /> : null}</div>
                  <div style={{ display: "flex", height: 1, background: "#4c535e" }} />
                  <div style={{ display: "flex", alignItems: "flex-start" }}>{t.outs[i] ? <div style={{ display: "flex", width: "100%", height: px(t.outs[i]), background: DOWN }} /> : null}</div>
                </div>
              ))}
            </div>
            <div style={{ display: "flex", justifyContent: "space-between", fontSize: 15, color: MUTED, marginTop: 6 }}>
              <div style={{ display: "flex" }}>{short(t.from)}</div>
              <div style={{ display: "flex" }}>in and out by {w === "24h" ? "hour" : "day"}</div>
              <div style={{ display: "flex" }}>{short(t.to)}</div>
            </div>
            <div style={{ display: "flex", marginTop: "auto", flexDirection: "column" }}>
              <OgCredit color={MUTED} size={16} />
              <div style={{ display: "flex", fontSize: 16, color: ACCENT, marginTop: 10 }}>proof-of-treasury.vercel.app/flows/{w}</div>
            </div>
          </div>
          <div style={{ display: "flex", flexDirection: "column", flex: 1, paddingLeft: 26 }}>
            <div style={{ display: "flex", fontSize: 14, letterSpacing: 2, color: MUTED, paddingBottom: 8, borderBottom: `1px solid ${BORDER}` }}>
              <div style={{ display: "flex", width: 110 }}>FUND</div>
              <div style={{ display: "flex", width: 96, justifyContent: "flex-end" }}>SHARE</div>
              <div style={{ display: "flex", flex: 1, justifyContent: "flex-end" }}>NET SOL</div>
            </div>
            {funds.map((x) => {
              const n = x.w[w];
              const share = Math.abs(n.net) / max;
              return (
                <div key={x.id} style={{ display: "flex", alignItems: "center", height: rowH, borderBottom: `1px solid ${BORDER}`, fontSize: 18 }}>
                  <div style={{ display: "flex", width: 110, color: ACCENT, fontWeight: 700 }}>{x.ticker}</div>
                  <div style={{ display: "flex", width: 96, justifyContent: "flex-end", fontSize: 16, color: x.quote ? (x.quote.change_pct > 0 ? UP : x.quote.change_pct < 0 ? DOWN : MUTED) : MUTED }}>
                    {x.quote ? `${x.quote.change_pct > 0 ? "+" : ""}${(x.quote.change_pct * 100).toFixed(2)}%` : "--"}
                  </div>
                  <div style={{ display: "flex", flex: 1, alignItems: "center", marginLeft: 18 }}>
                    <div style={{ display: "flex", width: 150, height: 8, background: "#161a20", position: "relative" }}>
                      {n.moves && Math.round(n.net) !== 0 ? (
                        <div style={{ display: "flex", position: "absolute", top: 0, bottom: 0, left: n.net > 0 ? 75 : 75 - Math.max(2, share * 75), width: Math.max(2, share * 75), background: n.net > 0 ? UP : DOWN }} />
                      ) : null}
                      <div style={{ display: "flex", position: "absolute", top: -2, bottom: -2, left: 75, width: 1, background: "#4c535e" }} />
                    </div>
                    <div style={{ display: "flex", flex: 1, justifyContent: "flex-end", color: n.moves ? color(n.net) : MUTED, fontWeight: 700 }}>{n.moves ? signed(n.net) : "no moves"}</div>
                  </div>
                </div>
              );
            })}
            <div style={{ display: "flex", alignItems: "center", height: 40, fontSize: 18, background: "rgba(255,178,36,0.12)", borderTop: `1px solid ${ACCENT}`, padding: "0 8px", marginTop: 2 }}>
              <div style={{ display: "flex", flex: 1, fontWeight: 700, letterSpacing: 2 }}>TOTAL, {d.funds.length} FUNDS</div>
              <div style={{ display: "flex", color: color(t.net), fontWeight: 700 }}>{signed(t.net)} SOL</div>
            </div>
          </div>
        </div>
      </div>
    ),
    size,
  );
}
