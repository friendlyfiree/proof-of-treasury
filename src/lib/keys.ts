import { useSyncExternalStore } from "react";

// The terminal's keys. F1 to F4 and Ctrl/Cmd+K always work; the single-key shortcuts (digits, letters, / and ?) can be
// switched off with the KEYS chip in the status bar, and the choice is kept in localStorage.

const STORE = "pot-keys";
const keyListeners = new Set<() => void>();

function subscribeKeys(listener: () => void) {
  keyListeners.add(listener);
  const onStorage = (e: StorageEvent) => e.key === STORE && listener();
  window.addEventListener("storage", onStorage);
  return () => {
    keyListeners.delete(listener);
    window.removeEventListener("storage", onStorage);
  };
}

/** Whether the single-key shortcuts are on (the default). */
export function keysOn(): boolean {
  try {
    return localStorage.getItem(STORE) !== "off";
  } catch {
    return true;
  }
}

export function setKeysOn(on: boolean) {
  try {
    localStorage.setItem(STORE, on ? "on" : "off");
  } catch {
    // private mode: the switch lasts until the page reloads
  }
  for (const l of keyListeners) l();
}

export const useKeysOn = () => useSyncExternalStore(subscribeKeys, keysOn, () => true);

/** How long a section key shows pressed before its page opens, for a click and a key press alike. */
export const PRESS_MS = 150;

const pressListeners = new Set<() => void>();
let pressed: string | null = null;
let timer: ReturnType<typeof setTimeout> | undefined;

function subscribePressed(listener: () => void) {
  pressListeners.add(listener);
  return () => pressListeners.delete(listener);
}

const setPressed = (k: string | null) => {
  pressed = k;
  for (const l of pressListeners) l();
};

/** The section key shown pressed right now, such as "F2". */
export const usePressed = () => useSyncExternalStore(subscribePressed, () => pressed, () => null);

/** Shows section key `k` pressed, then opens its page. */
export function press(k: string, open: () => void) {
  clearTimeout(timer);
  setPressed(k);
  timer = setTimeout(() => {
    open();
    setPressed(null);
  }, PRESS_MS);
}

/** A key that goes into a field: no shortcut may fire. */
export function typingIn(target: EventTarget | null): boolean {
  return target instanceof HTMLElement && (target.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(target.tagName));
}

/** Asks a panel with tabs to open the tab that holds a code (the event's detail), before the panel is rung. */
export const TAB_EVENT = "pot:tab";

/** The panel on this page that shows a code, alone or as one of its tabs. */
export const panelOf = (code: string) => document.querySelector<HTMLElement>(`section[data-code="${code}"], section[data-codes~="${code}"]`);

/** Scrolls to a panel on this page and rings it once. */
export function ringPanel(el: HTMLElement) {
  el.scrollIntoView({ block: "start", behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
  el.classList.remove("ring-once");
  void el.offsetWidth; // restarts the ring when the same panel is asked for again
  el.classList.add("ring-once");
}

// The HELP screen: ?, the HELP command and the KEYS chip open it. Until it is first opened, the status bar shows a hint.
const HELP_SEEN = "pot-help";
const HELP_EVENT = "pot:help";
const helpListeners = new Set<() => void>();

export const openHelp = () => window.dispatchEvent(new Event(HELP_EVENT));

export function onHelp(open: () => void) {
  window.addEventListener(HELP_EVENT, open);
  return () => window.removeEventListener(HELP_EVENT, open);
}

function helpSeen(): boolean {
  try {
    return localStorage.getItem(HELP_SEEN) === "1";
  } catch {
    return true;
  }
}

export function setHelpSeen() {
  try {
    localStorage.setItem(HELP_SEEN, "1");
  } catch {
    // private mode: the hint comes back on the next visit
  }
  for (const l of helpListeners) l();
}

/** Whether the HELP screen was opened before; the server renders as seen, so first visits add the hint after load. */
export const useHelpSeen = () =>
  useSyncExternalStore(
    (l) => {
      helpListeners.add(l);
      return () => helpListeners.delete(l);
    },
    helpSeen,
    () => true,
  );
