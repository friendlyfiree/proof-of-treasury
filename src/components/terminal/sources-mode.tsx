"use client";

import { useEffect, useSyncExternalStore } from "react";
import { keysOn, typingIn } from "@/lib/keys";
import { SOURCES, type SourceId, byKind, sourceLabel } from "@/lib/sources";

// Sources mode: every element with data-source gets an amber outline and labels naming the Coingecko endpoint, RPC
// method or other feed behind it. Labels live in a fixed layer on top of the page, so the layout never moves.
// Where they sit: on one line right of a title, the panel's (its header) or a figure's (data-source-at="title": its
// first child), so neither the title nor the figure is covered; data-source-at="above" puts them just above a headline
// figure that fills its width, reaching only into the space above its digits.

let on = false;
const listeners = new Set<() => void>();
const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => listeners.delete(l);
};

export function setSources(v: boolean) {
  on = v;
  document.documentElement.toggleAttribute("data-sources", v);
  for (const l of listeners) l();
}

export const useSources = () => useSyncExternalStore(subscribe, () => on, () => false);

/** The header switch. */
export function SourcesButton() {
  const v = useSources();
  return (
    <button
      type="button"
      aria-pressed={v}
      aria-keyshortcuts="X"
      onClick={() => setSources(!v)}
      title="Label every figure with the API behind it (X, Esc to close)"
      className={`border px-1.5 tracking-wider ${v ? "border-accent text-accent" : "border-border-strong text-muted-foreground"} hover:text-foreground`}
    >
      SOURCES
    </button>
  );
}

const isSource = (s: string): s is SourceId => s in SOURCES;
const idsOf = (el: Element) => (el.getAttribute("data-source") ?? "").split(" ").filter(isSource);

function legendText(ids: Set<SourceId>) {
  let cg = 0;
  let rpc = 0;
  for (const id of ids) {
    const k = SOURCES[id].kind;
    if (k === "coingecko") cg++;
    else if (k === "solana-rpc" || k === "solana-ws") rpc++;
  }
  const other = ids.size - cg - rpc;
  const n = (x: number, one: string, many: string) => `${x} ${x === 1 ? one : many}`;
  return `${n(cg, "Coingecko endpoint", "Coingecko endpoints")} and ${n(rpc, "Solana RPC method", "Solana RPC methods")} on this page${other ? `, plus ${n(other, "other source", "other sources")}` : ""}`;
}

/** Keys, the ?sources=1 switch and the label layer. Mounted once in the layout. */
export function SourcesLayer() {
  const v = useSources();

  useEffect(() => {
    if (new URLSearchParams(location.search).get("sources") === "1") setSources(true);
    const onKey = (ev: KeyboardEvent) => {
      if (ev.key === "Escape" && on && !typingIn(ev.target)) return setSources(false);
      if (ev.defaultPrevented || ev.repeat || ev.altKey || ev.ctrlKey || ev.metaKey || typingIn(ev.target) || !keysOn()) return;
      if (ev.key === "x" || ev.key === "X") {
        ev.preventDefault();
        setSources(!on);
      }
    };
    // capture, so X never reaches the command line's letter shortcut
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, []);

  useEffect(() => {
    if (!v) return;
    const layer = document.createElement("div");
    layer.className = "sources-layer";
    layer.setAttribute("role", "region");
    layer.setAttribute("aria-label", "Data sources");
    const legend = document.createElement("div");
    legend.className = "sources-legend";
    legend.setAttribute("aria-live", "polite");
    const text = document.createElement("span");
    const close = document.createElement("button");
    close.type = "button";
    close.textContent = "ESC";
    close.title = "Close sources mode";
    close.onclick = () => setSources(false);
    legend.append(text, close);
    layer.append(legend);
    document.body.append(layer);

    const groups = new Map<Element, { box: HTMLDivElement; key: string; w: number; at: string | null; title: Element | null }>();
    const scan = () => {
      const seen = new Set<SourceId>();
      const els = new Set(document.querySelectorAll("[data-source]"));
      for (const [el, g] of groups) {
        if (!els.has(el) || g.key !== el.getAttribute("data-source")) {
          g.box.remove();
          groups.delete(el);
        }
      }
      for (const el of els) {
        const ids = idsOf(el);
        ids.forEach((id) => seen.add(id));
        if (groups.has(el) || !ids.length) continue;
        const box = document.createElement("div");
        box.className = "sources-group";
        // one line: two labels show, or one with a +N chip, cut to fit; the rest open on hover, focus or a click on the chip
        const at = el.getAttribute("data-source-at");
        const title = el.tagName === "SECTION" ? el.querySelector(":scope > header h2") : at === "title" ? el.firstElementChild : null;
        const many = ids.length > 2;
        byKind(ids).forEach((id, i) => {
          const a = document.createElement("a");
          if (many && i >= 1) a.className = "more";
          a.href = SOURCES[id].docs;
          a.target = "_blank";
          a.rel = "noopener noreferrer";
          a.textContent = sourceLabel(id);
          a.title = `${sourceLabel(id)}: ${SOURCES[id].note}. Opens its docs.`;
          box.append(a);
        });
        if (many) {
          const b = document.createElement("button");
          b.type = "button";
          b.className = "more-chip";
          b.textContent = `+${ids.length - 1}`;
          b.title = byKind(ids).slice(1).map(sourceLabel).join("\n");
          b.setAttribute("aria-expanded", "false");
          b.onclick = () => b.setAttribute("aria-expanded", String(box.classList.toggle("open")));
          box.append(b);
        }
        layer.append(box);
        groups.set(el, { box, key: el.getAttribute("data-source") ?? "", w: -1, at, title });
      }
      text.textContent = legendText(seen);
    };

    // where a title's text ends, not its box: a block title is as wide as its parent
    const textRight = (t: Element) => {
      const range = document.createRange();
      range.selectNodeContents(t);
      return Math.min(range.getBoundingClientRect().right, t.getBoundingClientRect().right);
    };

    // Follow every element each frame: sticky headers, live numbers and opening panels all move things.
    let raf = 0;
    const place = () => {
      const h = innerHeight;
      for (const [el, g] of groups) {
        const r = el.getBoundingClientRect();
        if (!r.width || r.bottom < 0 || r.top > h) {
          g.box.style.display = "none";
          continue;
        }
        g.box.style.display = "";
        const w = Math.round(r.width);
        if (w !== g.w) {
          g.box.style.maxWidth = `${g.title ? Math.round(Math.min(r.width, Math.max(r.right - textRight(g.title) - 12, 120))) : w}px`;
          g.box.style.setProperty("--full", `${w}px`);
          g.w = w;
        }
        g.box.style.transform =
          g.at === "above" && r.top > 24
            ? `translate(${Math.round(r.right)}px, ${Math.round(r.top)}px) translate(-100%, calc(-100% + 6px))`
            : `translate(${Math.round(r.right)}px, ${Math.round(Math.max(r.top, 0))}px) translateX(-100%)`;
      }
      raf = requestAnimationFrame(place);
    };

    let pending = false;
    const mo = new MutationObserver((records) => {
      if (pending || records.every((m) => layer.contains(m.target))) return;
      pending = true;
      requestAnimationFrame(() => {
        pending = false;
        scan();
      });
    });
    scan();
    place();
    mo.observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ["data-source"] });
    return () => {
      cancelAnimationFrame(raf);
      mo.disconnect();
      layer.remove();
    };
  }, [v]);

  return null;
}
