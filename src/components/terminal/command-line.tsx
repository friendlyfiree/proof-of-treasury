"use client";

import { usePathname, useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import { flushSync } from "react-dom";
import { TAB_EVENT, keysOn, openHelp, panelOf, ringPanel, typingIn } from "@/lib/keys";
import { PANEL_ALIASES } from "@/lib/nav";
import { VERIFY_ETFS_EVENT } from "@/lib/verify-etfs";

export type Entry = { key: string; label: string; name: string; href: string; tag: "ETF" | "TRSY" | "GOV" | "CMD"; receipt?: boolean; why?: boolean; fill?: string; help?: boolean; read?: boolean };

// Function words, before or after the ticker: VERIFY ASOL, ASOL VERIFY, RCPT IB1T, WHY MSOL
const VERBS: Record<string, { label: string; what: string; query: string; why?: true }> = {
  VERIFY: { label: "VERIFY", what: "show the proof and re-check it live", query: "?verify=1" },
  RCPT: { label: "PROOF", what: "show the proof", query: "" },
  RECEIPT: { label: "PROOF", what: "show the proof", query: "" },
  PROOF: { label: "PROOF", what: "show the proof", query: "" },
  WHY: { label: "WHY", what: "why these addresses are its own", query: "#why", why: true },
};

// VERIFY ETFS: the SOL ETF monitor re-reads every fund at once
const ETFS = /^(ALL )?(SOL )?ETFS?$/;
const VERIFY_ETFS: Entry = { key: "VERIFY-ETFS", label: "VERIFY ETFS", name: "Every SOL ETF: re-read all their accounts live", href: "/etfs?verify=1#mon", tag: "CMD", read: true };

/** A verb and a holder in the query: the receipt commands for the holders that match the rest. */
function verbResults(entries: Entry[], query: string): Entry[] | null {
  const words = query.split(" ").filter(Boolean);
  const at = words.findIndex((w) => VERBS[w]);
  if (at < 0) return null;
  const v = VERBS[words[at]];
  const rest = words.filter((_, i) => i !== at).join(" ");
  const holders = entries.filter((e) => (v.why ? e.why : e.receipt));
  const hits = rest ? holders.map((e) => ({ e, s: score(e, rest) })).filter((x) => x.s > 0).sort((a, b) => b.s - a.s).map((x) => x.e) : holders;
  const all = v.label === "VERIFY" && (!rest || ETFS.test(rest)) ? [VERIFY_ETFS] : [];
  if (ETFS.test(rest)) return all;
  return [...all, ...hits.slice(0, 8 - all.length).map((e) => ({ key: `${v.label}-${e.key}`, label: `${v.label} ${e.label}`, name: `${e.name}: ${v.what}`, href: v.why ? `/entity/${e.key}${v.query}` : `/receipt/${e.key}${v.query}`, tag: e.tag }))];
}

function score(e: Entry, q: string): number {
  const label = e.label.toUpperCase();
  const name = e.name.toUpperCase();
  if (label === q) return 100;
  if (label.startsWith(q)) return 80;
  if (name.startsWith(q)) return 60;
  if (name.includes(q)) return 40;
  if (label.includes(q)) return 30;
  return 0;
}

/**
 * Ticker and command input: type GSOL and press Enter (or GO) to jump. "/" or Ctrl+K focuses it, and a letter typed
 * anywhere else starts a command with that letter, so "v a l Enter" works from any page. A panel code on the current page
 * scrolls to that panel.
 */
export function CommandLine({ entries }: { entries: Entry[] }) {
  const router = useRouter();
  const path = usePathname();
  const input = useRef<HTMLInputElement>(null);
  const [q, setQ] = useState("");
  const [open, setOpen] = useState(false);
  const [sel, setSel] = useState(0);
  // panel codes on this page that no command names, such as RISK or ADDR on a holder page
  const [here, setHere] = useState<Entry[]>([]);
  useEffect(() => {
    if (!open) return;
    const known = new Set(entries.map((e) => e.key));
    const found = new Map<string, Entry>();
    for (const el of document.querySelectorAll<HTMLElement>("section[data-code]")) {
      const code = el.dataset.code ?? "";
      if (code && !known.has(code) && !found.has(code)) found.set(code, { key: code, label: code, name: `${el.getAttribute("aria-label") ?? code}, on this page`, href: `${path}#${el.id}`, tag: "CMD" });
    }
    setHere([...found.values()]);
  }, [open, entries, path]);
  const all = useMemo(() => [...entries, ...here], [entries, here]);

  // "ASOL <GO>" and "ASOL GO" both end the command, but the GO at the end of a name such as BITGO stays
  const query = q.toUpperCase().replace(/(?:\s*<\s*GO\s*>?|\s+GO)\s*$/, "").trim();
  const results = useMemo(() => {
    if (!query) return all.filter((e) => e.tag === "CMD").slice(0, 8);
    const verb = verbResults(all, query);
    if (verb) return verb;
    return all
      .map((e) => ({ e, s: score(e, query) }))
      .filter((x) => x.s > 0)
      .sort((a, b) => b.s - a.s)
      .slice(0, 8)
      .map((x) => x.e);
  }, [all, query]);

  useEffect(() => {
    const onKey = (ev: KeyboardEvent) => {
      if (ev.defaultPrevented) return;
      // single keys: not in a field, not with a modifier, and only while the KEYS chip is on
      const single = !typingIn(ev.target) && !ev.ctrlKey && !ev.metaKey && !ev.altKey && keysOn();
      if ((single && ev.key === "/") || (ev.key.toLowerCase() === "k" && (ev.ctrlKey || ev.metaKey) && !ev.altKey && !ev.shiftKey)) {
        ev.preventDefault();
        input.current?.focus();
        setOpen(true);
      } else if (single && !ev.repeat && /^[a-z]$/i.test(ev.key)) {
        ev.preventDefault();
        flushSync(() => {
          setQ(ev.key);
          setSel(0);
          setOpen(true);
        });
        input.current?.focus();
        input.current?.setSelectionRange(1, 1);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const go = (e: Entry | undefined) => {
    if (!e) return;
    if (e.fill) {
      setQ(e.fill);
      setSel(0);
      input.current?.focus();
      return;
    }
    setQ("");
    setOpen(false);
    input.current?.blur();
    if (e.help) return openHelp();
    // on the ETF page the monitor starts a read; anywhere else the ETF page opens and reads on its own
    if (e.read && path === "/etfs") {
      window.dispatchEvent(new Event(VERIFY_ETFS_EVENT));
      const mon = document.querySelector<HTMLElement>('section[data-code="MON"]');
      if (mon) ringPanel(mon);
      return;
    }
    // a code whose panel is on this page scrolls there, opening its tab; anywhere else its page opens at the panel
    const code = PANEL_ALIASES[e.key] ?? e.key;
    const panel = e.tag === "CMD" ? panelOf(code) : null;
    if (panel) {
      window.dispatchEvent(new CustomEvent(TAB_EVENT, { detail: code }));
      ringPanel(panel);
    } else router.push(e.href);
  };

  return (
    <div className="relative w-full max-w-xl">
      <label className="flex h-8 items-center border border-border-strong bg-[#050607] focus-within:border-accent">
        <span className="px-2 text-[12px] font-semibold text-accent" aria-hidden="true">
          &gt;
        </span>
        <input
          ref={input}
          value={q}
          onChange={(e) => {
            setQ(e.target.value);
            setSel(0);
            setOpen(true);
          }}
          onFocus={() => setOpen(true)}
          onBlur={() => setTimeout(() => setOpen(false), 120)}
          onKeyDown={(e) => {
            if (e.key === "ArrowDown") {
              e.preventDefault();
              setSel((s) => Math.min(s + 1, results.length - 1));
            } else if (e.key === "ArrowUp") {
              e.preventDefault();
              setSel((s) => Math.max(s - 1, 0));
            } else if (e.key === "Enter") {
              e.preventDefault();
              go(results[sel]);
            } else if (e.key === "Escape") {
              setOpen(false);
              input.current?.blur();
            }
          }}
          placeholder="TICKER OR COMMAND, e.g. VERIFY ASOL <GO>"
          aria-label="Ticker or command"
          role="combobox"
          aria-expanded={open && results.length > 0}
          aria-controls="cmd-results"
          autoComplete="off"
          spellCheck={false}
          className="h-full min-w-0 flex-1 bg-transparent text-[12px] uppercase tracking-wide text-foreground placeholder:text-dim focus:outline-none"
        />
        <kbd className="mr-1.5 hidden border border-border-strong px-1.5 text-[12px] text-muted-foreground sm:block">/</kbd>
        <button
          type="button"
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => go(results[sel])}
          className="flex h-full items-center bg-accent px-3 text-[12px] font-semibold tracking-wider text-accent-foreground hover:brightness-110"
        >
          GO
        </button>
      </label>
      {open && results.length > 0 ? (
        <ul id="cmd-results" role="listbox" className="absolute inset-x-0 top-9 z-50 border border-border-strong bg-[#0a0c0f] shadow-2xl shadow-black/60">
          {results.map((e, i) => (
            <li key={e.key} role="option" aria-selected={i === sel}>
              <button
                type="button"
                onMouseDown={(ev) => ev.preventDefault()}
                onMouseEnter={() => setSel(i)}
                onClick={() => go(e)}
                className={`flex w-full items-center gap-3 px-3 py-1.5 text-left text-[12px] ${i === sel ? "bg-accent-soft" : ""}`}
              >
                <span className="w-24 shrink-0 truncate font-semibold text-accent">{e.label}</span>
                <span className="min-w-0 flex-1 truncate text-foreground">{e.name}</span>
                <span className="text-[12px] tracking-wider text-muted-foreground">{e.tag}</span>
              </button>
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}
