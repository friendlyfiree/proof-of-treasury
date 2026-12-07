"use client";

import { useEffect, useRef, useState } from "react";
import { CountUp } from "@/components/terminal/count-up";
import * as f from "@/lib/format";

/** Prices the live feed passes on each poll (window event "pot:prices"): Coingecko, cached a minute on the server. */
export const PRICE_EVENT = "pot:prices";

/**
 * The headline value, re-priced live: the coins found on-chain stay as read, their value follows Coingecko.
 * Counts up on load, then moves to each new value with a short flash, up green, down red.
 */
export function LiveTotal({ amounts, prices }: { amounts: Record<string, number>; prices: Record<string, number> }) {
  const at = useRef(prices);
  const total = (p: Record<string, number>) => Object.entries(amounts).reduce((s, [c, a]) => s + a * (p[c] ?? 0), 0);
  const first = total(prices);
  const [shown, setShown] = useState<number | null>(null);
  const [tone, setTone] = useState<"up" | "down" | null>(null);
  const from = useRef(first);

  useEffect(() => {
    let raf = 0;
    let fade: ReturnType<typeof setTimeout> | undefined;
    const on = (ev: Event) => {
      const live = (ev as CustomEvent<Record<string, number | null>>).detail ?? {};
      const next = { ...at.current, ...Object.fromEntries(Object.entries(live).filter((e): e is [string, number] => typeof e[1] === "number")) };
      at.current = next;
      const to = total(next);
      const start = from.current;
      if (Math.abs(to - start) < 1) return;
      setTone(to > start ? "up" : "down");
      clearTimeout(fade);
      fade = setTimeout(() => setTone(null), 1600);
      const quick = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      const t0 = performance.now();
      const tick = (t: number) => {
        const p = quick ? 1 : Math.min(Math.max((t - t0) / 900, 0), 1);
        const v = start + (to - start) * (1 - Math.pow(1 - p, 3));
        setShown(v);
        from.current = v;
        if (p < 1) raf = requestAnimationFrame(tick);
      };
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(tick);
    };
    window.addEventListener(PRICE_EVENT, on);
    return () => {
      window.removeEventListener(PRICE_EVENT, on);
      cancelAnimationFrame(raf);
      clearTimeout(fade);
    };
    // amounts never change on a page
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <>
      <span className={`transition-colors duration-700 ${tone === "up" ? "text-positive" : tone === "down" ? "text-negative" : ""}`}>
        {shown === null ? <CountUp to={first} format="usd" ms={1800} /> : <span className="tabular-nums">{f.usd(shown, "detailed")}</span>}
      </span>
    </>
  );
}

/**
 * The end of the lead: the time of the prices the page was built with, then "re-priced 14:03:22 UTC." once live
 * prices arrive. Both texts are measured in one grid cell (the hidden copies are CSS content, not page text), so
 * the box keeps the size of the longer one and the lead never reflows.
 */
export function PriceStamp({ at }: { at: string | null }) {
  const [time, setTime] = useState<string | null>(null);
  useEffect(() => {
    const on = (ev: Event) => {
      const live = (ev as CustomEvent<Record<string, number | null>>).detail ?? {};
      if (Object.values(live).some((v) => typeof v === "number")) setTime(new Date().toISOString().slice(11, 19));
    };
    window.addEventListener(PRICE_EVENT, on);
    return () => window.removeEventListener(PRICE_EVENT, on);
  }, []);
  const stored = at ? `Valued at Coingecko prices of ${f.day(at)}, ${at.slice(11, 16)} UTC.` : "Valued at Coingecko prices.";
  const live = (t: string) => `Valued at live prices, re-priced ${t} UTC.`;
  const ghost = "invisible before:content-[attr(data-text)]";
  return (
    <span className="inline-grid max-w-full align-top tabular-nums [&>*]:col-start-1 [&>*]:row-start-1">
      <span className={ghost} data-text={stored} aria-hidden="true" />
      <span className={ghost} data-text={live("00:00:00")} aria-hidden="true" />
      <span aria-live="polite">{time ? live(time) : stored}</span>
    </span>
  );
}

export const CHANGE_EVENT = "pot:changes";

/** Asks the site for Coingecko prices after the page loads and each minute while the tab is visible, and passes them on. */
export function PricePoller() {
  useEffect(() => {
    let stop = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const poll = async () => {
      if (document.visibilityState === "visible") {
        const body = (await fetch("/api/prices").then((r) => (r.ok ? r.json() : null)).catch(() => null)) as { stored?: boolean; prices: Record<string, { usd: number | null; change_24h: number | null }> } | null;
        // stored prices are the ones the page was built with: nothing to re-price
        if (body && !body.stored && !stop) {
          window.dispatchEvent(new CustomEvent(PRICE_EVENT, { detail: Object.fromEntries(Object.entries(body.prices).map(([c, p]) => [c, p.usd])) }));
          window.dispatchEvent(new CustomEvent(CHANGE_EVENT, { detail: Object.fromEntries(Object.entries(body.prices).map(([c, p]) => [c, p.change_24h])) }));
        }
      }
      if (!stop) timer = setTimeout(poll, 60_000);
    };
    const start = () => (timer = setTimeout(poll, 3500)); // after the page has settled
    if (document.readyState === "complete") start();
    else window.addEventListener("load", start, { once: true });
    return () => {
      stop = true;
      clearTimeout(timer);
      window.removeEventListener("load", start);
    };
  }, []);
  return null;
}

/** A coin price in the ticker that follows the live prices, with its 24 h change once known. */
export function LivePrice({ coin, usd }: { coin: string; usd: number }) {
  const [p, setP] = useState(usd);
  const [ch, setCh] = useState<number | null>(null);
  const [tone, setTone] = useState<"up" | "down" | null>(null);
  useEffect(() => {
    let fade: ReturnType<typeof setTimeout> | undefined;
    const onPrice = (ev: Event) => {
      const v = (ev as CustomEvent<Record<string, number | null>>).detail?.[coin];
      if (typeof v !== "number") return;
      setP((old) => {
        if (v !== old) {
          setTone(v > old ? "up" : "down");
          clearTimeout(fade);
          fade = setTimeout(() => setTone(null), 1600);
        }
        return v;
      });
    };
    const onChange = (ev: Event) => {
      const v = (ev as CustomEvent<Record<string, number | null>>).detail?.[coin];
      if (typeof v === "number") setCh(v);
    };
    window.addEventListener(PRICE_EVENT, onPrice);
    window.addEventListener(CHANGE_EVENT, onChange);
    return () => {
      window.removeEventListener(PRICE_EVENT, onPrice);
      window.removeEventListener(CHANGE_EVENT, onChange);
      clearTimeout(fade);
    };
  }, [coin]);
  return (
    <>
      <span className={`tabular-nums transition-colors duration-700 ${tone === "up" ? "text-positive" : tone === "down" ? "text-negative" : "text-foreground"}`}>{f.usd(p, "detailed")}</span>
      {/* the change keeps its room from the first paint, so the ticker does not move when it arrives */}
      <span className={`inline-block min-w-[6ch] tabular-nums ${ch === null ? "" : ch >= 0 ? "text-positive" : "text-negative"}`}>{ch !== null ? f.pct(ch / 100, { signed: true, decimals: 1 }) : null}</span>
    </>
  );
}

/** "SOL $56.84 -59%" after the ETF average entry in the ticker: the live price and how far it is from that entry. */
export function LiveVsEntry({ avg, usd }: { avg: number; usd: number }) {
  const [p, setP] = useState(usd);
  useEffect(() => {
    const on = (ev: Event) => {
      const v = (ev as CustomEvent<Record<string, number | null>>).detail?.solana;
      if (typeof v === "number") setP(v);
    };
    window.addEventListener(PRICE_EVENT, on);
    return () => window.removeEventListener(PRICE_EVENT, on);
  }, []);
  const change = p / avg - 1;
  return (
    <>
      <span className="text-dim" aria-hidden="true">
        ·
      </span>
      <span className="text-muted-foreground">SOL</span>
      <span className="-ml-1 text-foreground tabular-nums">{f.usd(p, "detailed")}</span>
      <span className="text-dim" aria-hidden="true">
        ·
      </span>
      <span className={`tabular-nums ${change < 0 ? "text-negative" : "text-positive"}`}>{f.pct(change, { signed: true, decimals: 0 })}</span>
    </>
  );
}
