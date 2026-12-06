import { useSyncExternalStore } from "react";

// One clock for every relative time on the page. It ticks each minute, and at once when the tab comes back.
// The server, and the first render in the browser, get null, so the HTML always matches.
const listeners = new Set<() => void>();
let now = 0;
let timer: ReturnType<typeof setInterval> | undefined;

function tick() {
  now = Date.now();
  for (const l of listeners) l();
}

const onVisible = () => {
  if (!document.hidden) tick();
};

function subscribe(listener: () => void) {
  listeners.add(listener);
  if (listeners.size === 1) {
    now = Date.now();
    timer = setInterval(tick, 60_000);
    document.addEventListener("visibilitychange", onVisible);
  }
  return () => {
    listeners.delete(listener);
    if (listeners.size) return;
    clearInterval(timer);
    document.removeEventListener("visibilitychange", onVisible);
  };
}

/** The visitor's clock in ms, updated every minute; null on the server and while the page hydrates. */
export function useNow(): number | null {
  return useSyncExternalStore(subscribe, () => now || (now = Date.now()), () => null);
}
