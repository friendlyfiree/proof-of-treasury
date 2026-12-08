"use client";

import { useEffect, useRef, useState } from "react";
import { keysOn, onHelp, setHelpSeen, setKeysOn, typingIn, useKeysOn } from "@/lib/keys";
import { COMMANDS, PANELS, PANEL_ALIASES, SECTIONS } from "@/lib/nav";

const KEYS: [string, string][] = [
  ...SECTIONS.map((s, i): [string, string] => [`${s.k} or ${i + 1}`, s.label]),
  ["/ or Ctrl+K", "Command line"],
  ["A letter", "Starts a command with that letter"],
  ["X", "Sources: the API behind every figure"],
  ["?", "This screen"],
  ["Esc", "Close"],
];

const FORMS: [string, string][] = [
  ["ASOL", "A ticker or a name opens its page"],
  ["VERIFY ASOL", "Its proof, re-read live in your browser"],
  ["VERIFY ETFS", "Every SOL ETF account, re-read live at once"],
  ["WHY ASOL", "Why these addresses are its own"],
  ["HELP", "This screen"],
];

const CODES = [...COMMANDS.filter((c) => !("k" in c)), ...PANELS].filter((c) => !PANEL_ALIASES[c.cmd]);

const Row = ({ k, v, w = "w-28 sm:w-32" }: { k: string; v: string; w?: string }) => (
  <div className="flex gap-3 py-0.5">
    <dt className={`${w} shrink-0 font-semibold text-accent`}>{k}</dt>
    <dd className="min-w-0 text-foreground">{v}</dd>
  </div>
);

/** The HELP screen: every key and command form, in the terminal's look. Opened by ?, the HELP command and the KEYS chip. */
export function HelpScreen() {
  const [open, setOpen] = useState(false);
  const on = useKeysOn();
  const box = useRef<HTMLDivElement>(null);
  const back = useRef<HTMLElement | null>(null);

  useEffect(() => {
    const show = () => {
      back.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
      setHelpSeen();
      setOpen(true);
    };
    // the character, not the key: ? sits on different keys on Turkish, US and other layouts
    const onKey = (ev: KeyboardEvent) => {
      if (ev.key !== "?" || ev.defaultPrevented || ev.repeat || ev.ctrlKey || ev.metaKey || ev.altKey || typingIn(ev.target) || !keysOn()) return;
      ev.preventDefault();
      show();
    };
    window.addEventListener("keydown", onKey);
    const off = onHelp(show);
    return () => {
      window.removeEventListener("keydown", onKey);
      off();
    };
  }, []);

  useEffect(() => {
    if (open) box.current?.querySelector<HTMLElement>("button")?.focus();
  }, [open]);

  if (!open) return null;
  const close = () => {
    setOpen(false);
    back.current?.focus();
  };
  // Esc closes; Tab stays inside the screen while it is open
  const onKeyDown = (ev: React.KeyboardEvent) => {
    if (ev.key === "Escape") {
      ev.preventDefault();
      ev.stopPropagation();
      close();
    } else if (ev.key === "Tab") {
      const items = [...(box.current?.querySelectorAll<HTMLElement>("button, a[href]") ?? [])];
      const first = items[0];
      const last = items[items.length - 1];
      if (ev.shiftKey && document.activeElement === first) {
        ev.preventDefault();
        last?.focus();
      } else if (!ev.shiftKey && document.activeElement === last) {
        ev.preventDefault();
        first?.focus();
      }
    }
  };

  return (
    <div className="fixed inset-0 z-[70] flex items-start justify-center bg-black/70 p-3 pt-[8vh] sm:p-6 sm:pt-[10vh]" onMouseDown={(e) => e.target === e.currentTarget && close()}>
      <div
        ref={box}
        role="dialog"
        aria-modal="true"
        aria-labelledby="help-title"
        onKeyDown={onKeyDown}
        className="flex max-h-[84vh] w-full max-w-2xl flex-col border border-border-strong bg-card text-[12px] shadow-2xl shadow-black/60"
      >
        <header className="flex min-h-8 shrink-0 items-center justify-between gap-3 border-b border-border bg-panel-head pr-1">
          <div className="flex min-w-0 items-stretch gap-2.5">
            <span className="flex min-h-8 shrink-0 items-center bg-accent px-2 font-semibold tracking-wider text-accent-foreground">HELP</span>
            <h2 id="help-title" className="self-center font-medium uppercase tracking-[0.14em] text-foreground">
              Keys and commands
            </h2>
          </div>
          <button type="button" onClick={close} className="min-h-7 px-2 tracking-wider text-muted-foreground hover:text-accent">
            ESC
          </button>
        </header>
        <div className="min-h-0 space-y-4 overflow-y-auto px-4 py-3">
          <section>
            <h3 className="mb-1 tracking-[0.16em] text-muted-foreground">KEYS</h3>
            <dl>
              {KEYS.map(([k, v]) => (
                <Row key={k} k={k} v={v} />
              ))}
            </dl>
          </section>
          <section>
            <h3 className="mb-1 tracking-[0.16em] text-muted-foreground">IN THE COMMAND LINE</h3>
            <dl>
              {FORMS.map(([k, v]) => (
                <Row key={k} k={k} v={v} />
              ))}
            </dl>
          </section>
          <section>
            <h3 className="mb-1 tracking-[0.16em] text-muted-foreground">PANEL CODES</h3>
            <p className="mb-1 font-sans text-muted-foreground">Type a code and press Enter: its panel opens. Holder pages add their own, such as RISK or ADDR.</p>
            <dl className="grid sm:grid-cols-2 sm:gap-x-4">
              {CODES.map((c) => (
                <Row key={c.cmd} k={c.cmd} v={c.name} w="w-14" />
              ))}
            </dl>
          </section>
          <section className="border-t border-border pt-3">
            <h3 className="mb-1 tracking-[0.16em] text-muted-foreground">SINGLE KEYS</h3>
            <p className="font-sans text-muted-foreground">
              {on
                ? "1 to 4, letters, /, X and ? are on. Switch them off if they get in the way of a screen reader or another tool. F1 to F4, Ctrl+K and HELP always work."
                : "Single keys are off: 1 to 4, letters, /, X and ? do nothing. F1 to F4, Ctrl+K and HELP still work. Switch them back on with the button below."}
            </p>
            <button
              type="button"
              aria-pressed={on}
              onClick={() => setKeysOn(!on)}
              className={`mt-2 min-h-7 border px-2 tracking-wider ${on ? "border-accent text-accent" : "border-border-strong text-muted-foreground"} hover:text-foreground`}
            >
              KEYS {on ? "ON" : "OFF"}
            </button>
          </section>
        </div>
      </div>
    </div>
  );
}
