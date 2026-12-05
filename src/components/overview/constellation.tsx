"use client";

import { useEffect, useRef } from "react";
import type { Constellation as Data } from "@/lib/data";
import * as f from "@/lib/format";

type Node = { x: number; y: number; r: number; a: number };
type Particle = { link: number; t: number; speed: number };

const css = (name: string) => getComputedStyle(document.documentElement).getPropertyValue(name).trim();

/**
 * Funds (inner ring) and the validators they delegate to (outer ring). Every line is real delegated
 * stake read on Solana; line width and the number of moving dots scale with the SOL on it.
 */
export function Constellation({ data }: { data: Data }) {
  const wrap = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const el = canvas.current!;
    const box = wrap.current!;
    const ctx = el.getContext("2d")!;
    const accent = css("--accent") || "#ffb224";
    const muted = css("--muted-foreground") || "#7f8794";
    const font = getComputedStyle(document.body).fontFamily;
    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    const maxFund = Math.max(...data.funds.map((x) => x.sol));
    const maxVal = Math.max(...data.validators.map((x) => x.sol));
    const maxLink = Math.max(...data.links.map((x) => x.sol));
    const particles: Particle[] = [];
    data.links.forEach((l, i) => {
      const n = 1 + Math.round(5 * Math.sqrt(l.sol / maxLink));
      for (let k = 0; k < n; k++) particles.push({ link: i, t: Math.random(), speed: 0.00006 + Math.random() * 0.00008 });
    });

    let w = 0;
    let h = 0;
    let hover = -1;
    let mouse = { x: -1, y: -1 };
    const funds: Node[] = data.funds.map((d, i) => ({ x: 0, y: 0, r: 4 + 16 * Math.sqrt(d.sol / maxFund), a: (i / data.funds.length) * Math.PI * 2 }));
    const vals: Node[] = data.validators.map((d, i) => ({ x: 0, y: 0, r: 3 + 7 * Math.sqrt(d.sol / maxVal), a: (i / data.validators.length) * Math.PI * 2 + 0.2 }));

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

    const place = (time: number) => {
      const cx = w / 2;
      const cy = h / 2;
      const spin = still ? 0 : time * 0.000018;
      funds.forEach((n) => {
        n.x = cx + Math.cos(n.a - spin * 0.6) * w * 0.17;
        n.y = cy + Math.sin(n.a - spin * 0.6) * h * 0.2;
      });
      vals.forEach((n) => {
        n.x = cx + Math.cos(n.a + spin) * w * 0.38;
        n.y = cy + Math.sin(n.a + spin) * h * 0.4;
      });
    };

    const curve = (i: number) => {
      const l = data.links[i];
      const a = funds[l.f];
      const b = vals[l.v];
      // bend toward the centre so lines read as orbits, not spokes
      return { a, b, cx: (a.x + b.x) / 2 + (w / 2 - (a.x + b.x) / 2) * 0.35, cy: (a.y + b.y) / 2 + (h / 2 - (a.y + b.y) / 2) * 0.35 };
    };

    const point = (c: ReturnType<typeof curve>, t: number) => ({
      x: (1 - t) * (1 - t) * c.a.x + 2 * (1 - t) * t * c.cx + t * t * c.b.x,
      y: (1 - t) * (1 - t) * c.a.y + 2 * (1 - t) * t * c.cy + t * t * c.b.y,
    });

    let last = performance.now();
    let raf = 0;
    let visible = true;

    const draw = (time: number) => {
      const dt = Math.min(time - last, 50);
      last = time;
      place(time);
      ctx.clearRect(0, 0, w, h);

      hover = -1;
      funds.forEach((n, i) => {
        if (Math.hypot(mouse.x - n.x, mouse.y - n.y) < n.r + 10) hover = i;
      });

      // links
      data.links.forEach((l, i) => {
        const c = curve(i);
        const s = Math.sqrt(l.sol / maxLink);
        const on = hover === -1 || hover === l.f;
        ctx.strokeStyle = accent;
        ctx.globalAlpha = on ? 0.12 + 0.45 * s : 0.03;
        ctx.lineWidth = 0.6 + 2.4 * s;
        ctx.beginPath();
        ctx.moveTo(c.a.x, c.a.y);
        ctx.quadraticCurveTo(c.cx, c.cy, c.b.x, c.b.y);
        ctx.stroke();
      });

      // moving stake
      ctx.globalCompositeOperation = "lighter";
      for (const p of particles) {
        if (!still) p.t = (p.t + p.speed * dt) % 1;
        const l = data.links[p.link];
        if (hover !== -1 && hover !== l.f) continue;
        const q = point(curve(p.link), p.t);
        const fade = Math.sin(p.t * Math.PI);
        ctx.fillStyle = accent;
        ctx.globalAlpha = 0.15 * fade;
        ctx.beginPath();
        ctx.arc(q.x, q.y, 4, 0, Math.PI * 2);
        ctx.fill();
        ctx.globalAlpha = 0.9 * fade;
        ctx.beginPath();
        ctx.arc(q.x, q.y, 1.3, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalCompositeOperation = "source-over";

      // validators
      ctx.font = `10px ${font}`;
      vals.forEach((n, i) => {
        ctx.globalAlpha = 0.9;
        ctx.fillStyle = muted;
        ctx.fillRect(n.x - n.r / 2, n.y - n.r / 2, n.r, n.r);
        if (i < 9 || i === vals.length - 1) {
          const name = data.validators[i].name; // base58 is case-sensitive: never change case
          ctx.globalAlpha = 0.9;
          ctx.textAlign = n.x < w / 2 ? "right" : "left";
          ctx.fillText(name.length > 18 ? `${name.slice(0, 17)}.` : name, n.x + (n.x < w / 2 ? -8 : 8), n.y + 3);
        }
      });

      // funds
      ctx.font = `600 11px ${font}`;
      funds.forEach((n, i) => {
        const on = hover === -1 || hover === i;
        ctx.globalAlpha = on ? 0.18 : 0.05;
        ctx.fillStyle = accent;
        ctx.beginPath();
        ctx.arc(n.x, n.y, n.r + 5, 0, Math.PI * 2);
        ctx.fill();
        ctx.globalAlpha = on ? 1 : 0.3;
        ctx.beginPath();
        ctx.arc(n.x, n.y, n.r, 0, Math.PI * 2);
        ctx.fill();
      });
      // tickers after every node, pointing away from the centre, so a big node never covers a neighbour's name
      ctx.textAlign = "center";
      ctx.lineWidth = 3;
      ctx.strokeStyle = "#0a0c0f";
      funds.forEach((n, i) => {
        const t = data.funds[i].ticker;
        const dx = n.x - w / 2;
        const dy = n.y - h / 2;
        const len = Math.hypot(dx, dy) || 1;
        const half = ctx.measureText(t).width / 2;
        const x = n.x + (dx / len) * (n.r + 8 + half);
        const y = n.y + (dy / len) * (n.r + 12) + 4;
        ctx.globalAlpha = hover === -1 || hover === i ? 1 : 0.3;
        ctx.strokeText(t, x, y);
        ctx.fillStyle = "#f2f2f2";
        ctx.fillText(t, x, y);
      });

      if (hover !== -1) {
        const d = data.funds[hover];
        const n = funds[hover];
        const text = `${d.ticker}  ${f.sol(d.sol)} SOL ON-CHAIN`;
        ctx.font = `11px ${font}`;
        const tw = ctx.measureText(text).width;
        ctx.globalAlpha = 0.95;
        ctx.fillStyle = "#0a0c0f";
        ctx.fillRect(n.x - tw / 2 - 8, n.y + n.r + 8, tw + 16, 22);
        ctx.fillStyle = accent;
        ctx.textAlign = "center";
        ctx.fillText(text, n.x, n.y + n.r + 23);
      }
      ctx.globalAlpha = 1;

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
      if (visible && !still) {
        last = performance.now();
        raf = requestAnimationFrame(draw);
      }
    });
    io.observe(box);
    const onMove = (e: PointerEvent) => {
      const r = el.getBoundingClientRect();
      mouse = { x: e.clientX - r.left, y: e.clientY - r.top };
      if (still) draw(performance.now());
    };
    const onLeave = () => {
      mouse = { x: -1, y: -1 };
      if (still) draw(performance.now());
    };
    el.addEventListener("pointermove", onMove);
    el.addEventListener("pointerleave", onLeave);
    raf = requestAnimationFrame(draw);

    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
      io.disconnect();
      el.removeEventListener("pointermove", onMove);
      el.removeEventListener("pointerleave", onLeave);
    };
  }, [data]);

  return (
    <div ref={wrap} className="absolute inset-0">
      <canvas ref={canvas} role="img" aria-label="Real delegated stake from SOL funds to validators, read on Solana" />
    </div>
  );
}
