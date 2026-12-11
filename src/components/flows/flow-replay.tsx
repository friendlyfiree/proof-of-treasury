"use client";

import { useEffect, useRef } from "react";
import type { FlowEv, FlowFund } from "@/lib/data";
import * as f from "@/lib/format";

const css = (n: string) => getComputedStyle(document.documentElement).getPropertyValue(n).trim();

type Particle = { e: FlowEv; born: number };
// half the width of a fund's box in the middle: room for its logo and ticker
const HALF = 41;

/**
 * Time-lapse replay of real fund transactions. Outside wallets on the left, funds in the middle,
 * validators on the right. Each dot is one transaction, sized by SOL, fired at its real time.
 */
export function FlowReplay({ funds, events, from, to, loopMs, playing }: { funds: FlowFund[]; events: FlowEv[]; from: number; to: number; loopMs: number; playing: boolean }) {
  const wrap = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const playRef = useRef(playing);
  playRef.current = playing;

  useEffect(() => {
    const el = canvas.current!;
    const box = wrap.current!;
    const ctx = el.getContext("2d")!;
    const font = getComputedStyle(document.body).fontFamily;
    const C = {
      IN: css("--positive"),
      OUT: css("--negative"),
      STAKE: css("--accent"),
      UNSTAKE: css("--muted-foreground"),
      fg: css("--foreground"),
      muted: css("--muted-foreground"),
      dim: css("--dim"),
      border: css("--border-strong"),
    };
    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    // each fund's logo, from the site's own files, drawn once it has loaded
    const logos = funds.map((fd) => {
      if (!fd.logo) return null;
      const img = new Image();
      // a still replay draws once: draw again when a logo arrives
      img.onload = () => {
        if (still) draw(performance.now());
      };
      img.src = fd.logo;
      return img;
    });

    const list = events.filter((e) => e.t >= from && e.t <= to).sort((a, b) => a.t - b.t);
    // funds with activity in this window, busiest on top
    const vol = new Map<number, number>();
    for (const e of list) vol.set(e.f, (vol.get(e.f) ?? 0) + e.s);
    const order = [...vol.entries()].sort((a, b) => b[1] - a[1]).map(([i]) => i);
    const row = new Map(order.map((fi, r) => [fi, r]));

    let w = 0;
    let h = 0;
    const resize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      w = box.clientWidth;
      h = box.clientHeight;
      el.width = w * dpr;
      el.height = h * dpr;
      el.style.width = `${w}px`;
      el.style.height = `${h}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };

    let clock = still ? loopMs : 0; // replay position in ms of real time
    let next = 0; // index of the next event to fire
    let net = new Map<number, number>();
    // SOL moved so far in this loop, per fund and direction: drawn as ribbons that thicken as the replay runs
    type Acc = Record<FlowEv["k"], number>;
    let acc = new Map<number, Acc>();
    const add = (e: FlowEv) => {
      const a = acc.get(e.f) ?? ({ IN: 0, OUT: 0, STAKE: 0, UNSTAKE: 0 } as Acc);
      a[e.k] += e.s;
      acc.set(e.f, a);
    };
    let fired: FlowEv[] = [];
    const parts: Particle[] = [];
    const pulses: { fi: number; born: number; color: string }[] = [];
    if (still) {
      for (const e of list) if (e.k === "IN" || e.k === "OUT") net.set(e.f, (net.get(e.f) ?? 0) + (e.k === "IN" ? e.s : -e.s));
      for (const e of list) add(e);
      fired = list.slice(-5).reverse();
      next = list.length;
    }

    const X = () => ({ left: Math.max(70, w * 0.1), mid: w * 0.5, right: Math.min(w - 70, w * 0.9) });
    const top = 54;
    const bottom = 96;
    const Y = (fi: number) => {
      const n = Math.max(order.length, 1);
      const r = row.get(fi) ?? 0;
      return top + ((r + 0.5) / n) * (h - top - bottom);
    };
    const radius = (s: number) => 1.5 + 1.7 * Math.log10(Math.max(s, 1));
    const DUR = 1300;

    let last = performance.now();
    let raf = 0;
    let visible = true;

    const draw = (now: number) => {
      const dt = Math.min(now - last, 250);
      last = now;
      if (playRef.current && !still) {
        clock += dt;
        if (clock >= loopMs) {
          clock = 0;
          next = 0;
          net = new Map();
          acc = new Map();
          fired = [];
        }
        const at = from + (clock / loopMs) * (to - from);
        while (next < list.length && list[next].t <= at) {
          const e = list[next++];
          parts.push({ e, born: now });
          add(e);
          if (e.k === "IN" || e.k === "OUT") net.set(e.f, (net.get(e.f) ?? 0) + (e.k === "IN" ? e.s : -e.s));
          fired = [e, ...fired].slice(0, 5);
        }
      }
      const { left, mid, right } = X();
      ctx.clearRect(0, 0, w, h);

      // columns
      ctx.font = `10px ${font}`;
      ctx.fillStyle = C.muted;
      ctx.textAlign = "center";
      ctx.fillText("OUTSIDE WALLETS", left, top - 18);
      ctx.fillText("FUNDS", mid, top - 18);
      ctx.fillText("VALIDATORS", right, top - 18);
      ctx.strokeStyle = C.border;
      ctx.setLineDash([2, 4]);
      for (const x of [left, right]) {
        ctx.beginPath();
        ctx.moveTo(x, top - 8);
        ctx.lineTo(x, h - bottom + 8);
        ctx.stroke();
      }
      ctx.setLineDash([]);

      // ribbons: IN above and OUT below the rail on the left, STAKE above and UNSTAKE below on the right
      for (const [fi, a] of acc) {
        const y = Y(fi);
        const segs: [FlowEv["k"], number, number, number][] = [
          ["IN", left, mid - HALF, -3],
          ["OUT", left, mid - HALF, 3],
          ["STAKE", mid + HALF, right, -3],
          ["UNSTAKE", mid + HALF, right, 3],
        ];
        for (const [k, x0, x1, dy] of segs) {
          if (!a[k]) continue;
          const g = ctx.createLinearGradient(x0, 0, x1, 0);
          const near = k === "IN" || k === "UNSTAKE" ? 1 : 0; // brighter where the SOL arrives
          g.addColorStop(near ? 0 : 1, "rgba(0,0,0,0)");
          g.addColorStop(near ? 1 : 0, C[k]);
          ctx.strokeStyle = g;
          ctx.globalAlpha = 0.32;
          ctx.lineWidth = Math.min(16, 1.5 + 3 * Math.log10(1 + a[k] / 50));
          ctx.beginPath();
          ctx.moveTo(x0, y + dy);
          ctx.lineTo(x1, y + dy);
          ctx.stroke();
        }
      }
      ctx.globalAlpha = 1;
      ctx.lineWidth = 1;

      // fund rails and labels
      for (const fi of order) {
        const y = Y(fi);
        ctx.strokeStyle = C.border;
        ctx.globalAlpha = 0.5;
        ctx.beginPath();
        ctx.moveTo(left, y);
        ctx.lineTo(right, y);
        ctx.stroke();
        ctx.globalAlpha = 1;
        ctx.fillStyle = "#0c0e11";
        ctx.fillRect(mid - HALF, y - 9, HALF * 2, 18);
        ctx.strokeStyle = C.border;
        ctx.strokeRect(mid - HALF, y - 9, HALF * 2, 18);
        // the fund's logo at the left of its box, once the image has loaded
        const logo = logos[fi];
        const lit = !!logo && logo.complete && logo.naturalWidth > 0;
        if (lit) ctx.drawImage(logo, mid - HALF + 4, y - 6, 12, 12);
        ctx.font = `600 11px ${font}`;
        ctx.fillStyle = C.STAKE;
        ctx.textAlign = "center";
        ctx.fillText(funds[fi].ticker, lit ? mid + 7 : mid, y + 4);
        const n = net.get(fi) ?? 0;
        if (Math.abs(n) >= 1) {
          ctx.font = `11px ${font}`;
          ctx.textAlign = "left";
          ctx.fillStyle = n > 0 ? C.IN : C.OUT;
          ctx.fillText(`${n > 0 ? "+" : "-"}${f.sol(Math.abs(n))}`, mid + HALF + 8, y + 4);
        }
      }

      // pulses where dots land
      for (let i = pulses.length - 1; i >= 0; i--) {
        const p = pulses[i];
        const age = (now - p.born) / 600;
        if (age > 1) {
          pulses.splice(i, 1);
          continue;
        }
        ctx.strokeStyle = p.color;
        ctx.globalAlpha = 1 - age;
        ctx.beginPath();
        ctx.arc(mid, Y(p.fi), 12 + age * 18, 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.globalAlpha = 1;

      // moving transactions
      ctx.globalCompositeOperation = "lighter";
      for (let i = parts.length - 1; i >= 0; i--) {
        const p = parts[i];
        const k = (now - p.born) / DUR;
        if (k >= 1) {
          if (p.e.k === "IN" || p.e.k === "UNSTAKE") pulses.push({ fi: p.e.f, born: now, color: C[p.e.k] });
          parts.splice(i, 1);
          continue;
        }
        const ease = 1 - Math.pow(1 - k, 2);
        const [a, b] = p.e.k === "IN" ? [left, mid - HALF] : p.e.k === "OUT" ? [mid - HALF, left] : p.e.k === "STAKE" ? [mid + HALF, right] : [right, mid + HALF];
        const x = a + (b - a) * ease;
        const y = Y(p.e.f) + Math.sin(ease * Math.PI) * -10;
        const r = radius(p.e.s);
        ctx.fillStyle = C[p.e.k];
        ctx.globalAlpha = 0.18;
        ctx.beginPath();
        ctx.arc(x, y, r * 2.2, 0, Math.PI * 2);
        ctx.fill();
        ctx.globalAlpha = 0.95;
        ctx.beginPath();
        ctx.arc(x, y, r, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalCompositeOperation = "source-over";
      ctx.globalAlpha = 1;

      // replay clock and progress
      const at = from + (clock / loopMs) * (to - from);
      const d = new Date(at);
      ctx.font = `11px ${font}`;
      ctx.textAlign = "left";
      ctx.fillStyle = C.fg;
      ctx.fillText(`REPLAY ${f.day(d.toISOString()).toUpperCase()} ${d.toISOString().slice(11, 16)} UTC`, 12, 18);
      ctx.fillStyle = C.dim;
      ctx.textAlign = "right";
      ctx.fillText(`${f.num(Math.round((to - from) / loopMs))}x SPEED${playRef.current || still ? "" : ", PAUSED"}`, w - 12, 18);
      ctx.fillStyle = C.border;
      ctx.fillRect(12, h - 8, w - 24, 2);
      ctx.fillStyle = C.STAKE;
      ctx.fillRect(12, h - 8, (w - 24) * (clock / loopMs), 2);

      // last fired transactions
      ctx.textAlign = "left";
      fired.forEach((e, i) => {
        const t = new Date(e.t).toISOString();
        ctx.globalAlpha = 1 - i * 0.17;
        ctx.fillStyle = C.dim;
        ctx.fillText(`${t.slice(5, 10)} ${t.slice(11, 16)}`, 12, h - 74 + i * 13);
        ctx.fillStyle = C[e.k];
        ctx.fillText(e.k.padEnd(7, " "), 100, h - 74 + i * 13);
        ctx.fillStyle = C.fg;
        ctx.fillText(`${funds[e.f].ticker} ${f.sol(e.s)} SOL${e.c ? (e.k === "IN" ? ` from ${e.c}` : e.k === "OUT" ? ` to ${e.c}` : ` ${e.c}`) : ""}`, 162, h - 74 + i * 13);
      });
      ctx.globalAlpha = 1;
      if (!list.length) {
        ctx.fillStyle = C.muted;
        ctx.textAlign = "center";
        ctx.fillText("No fund transactions in this window", w / 2, h / 2);
      }

      if (!still && visible) raf = requestAnimationFrame(draw);
    };

    resize();
    const ro = new ResizeObserver(() => {
      resize();
      if (still) draw(performance.now());
    });
    ro.observe(box);
    const io = new IntersectionObserver(([e]) => {
      visible = e.isIntersecting;
      cancelAnimationFrame(raf);
      if (visible) {
        last = performance.now();
        raf = requestAnimationFrame(draw);
      }
    });
    io.observe(box);
    raf = requestAnimationFrame(draw);
    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
      io.disconnect();
    };
  }, [funds, events, from, to, loopMs]);

  return (
    <div ref={wrap} className="relative h-[440px] w-full">
      <canvas ref={canvas} role="img" aria-label="Time-lapse replay of real SOL transactions into and out of fund wallets" />
    </div>
  );
}
