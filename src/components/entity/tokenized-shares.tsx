import { Panel } from "@/components/terminal/panel";
import { ExtLink } from "@/components/ui";
import type { Tokenized } from "@/lib/data";
import * as f from "@/lib/format";

const TIP =
  "The aggregated price of this holder's tokenized shares on chains, from Coingecko's real-world asset data: the price that still moves when the US market is closed. The exchange price stays the main one.";

/** The on-chain price of a holder's tokenized shares next to Coingecko's mNAV, and where they trade on Solana. */
export function TokenizedShares({ t, i = 0 }: { t: Tokenized | null; i?: number }) {
  if (!t || (!t.live && !t.solana.length)) return null;
  return (
    <Panel code="TKN" title="Tokenized shares" meta="Coingecko RWA, twice a day" credit="cg" source={["cg-rwa", "cg-treasury-entity"]} i={i}>
      {t.live ? (
        <dl className="grid grid-cols-[1fr_auto] gap-x-3 gap-y-1 px-4 py-3 text-[12px]">
          <dt className="text-muted-foreground" title={TIP}>
            On-chain (tokenized) <span className="text-dim">ⓘ</span>
          </dt>
          <dd className="text-right tabular-nums" title={TIP}>
            {f.usd(t.price, "detailed")}
            <span className={`ml-2 ${(t.change_24h ?? 0) < 0 ? "text-negative" : "text-positive"}`}>{f.pct((t.change_24h ?? 0) / 100, { signed: true })}</span>
          </dd>
          <dt className="text-muted-foreground">24h volume</dt>
          <dd className="text-right tabular-nums">{f.usd(t.volume_24h, "detailed")}</dd>
          {t.m_nav !== null ? (
            <>
              <dt className="text-muted-foreground">mNAV at the exchange price</dt>
              <dd className="text-right tabular-nums">{f.ratio(t.m_nav)}</dd>
            </>
          ) : null}
          {t.m_nav_onchain !== null ? (
            <>
              <dt className="text-muted-foreground">mNAV at the on-chain price</dt>
              <dd className="text-right tabular-nums">
                {f.ratio(t.m_nav_onchain)} <span className="text-dim">indicative</span>
              </dd>
            </>
          ) : null}
        </dl>
      ) : (
        <p className="px-4 py-3 text-[12px] text-dim">No on-chain price: its tokenized shares traded under $10,000 in 24 h, or not in the last day.</p>
      )}
      {t.solana.length ? (
        <ul className="border-t border-border px-4 py-2 text-[12px]">
          {t.solana.map((s) => (
            <li key={s.address} className="truncate">
              <span className="text-muted-foreground">Also trades on Solana as </span>
              <ExtLink href={`https://solscan.io/token/${s.address}`}>{s.name}</ExtLink>
            </li>
          ))}
        </ul>
      ) : null}
      {t.live ? (
        <p className="border-t border-border px-4 py-2 font-sans text-[12px] text-dim">
          {t.m_nav !== null ? "Both mNAVs use" : "The mNAV uses"} Coingecko&apos;s NAV per share. The on-chain price is shown only with $10,000 or more
          traded in 24 h and an update in the last day.
        </p>
      ) : null}
    </Panel>
  );
}
