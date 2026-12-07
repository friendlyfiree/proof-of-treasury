import { useSyncExternalStore } from "react";

// The funds' validators as block makers, shared by everything on the staking page that shows them: their leader
// windows this epoch (/api/leaders) and the blocks they made so far (/api/blocks). Each is fetched while something on
// the page needs it and the tab is visible, at most as often as the route itself changes.

export type Leaders = {
  epoch: number;
  first_slot: number;
  slots_in_epoch: number;
  window: number;
  /** by node identity; windows are offsets of each window's first slot from the epoch's first slot */
  leaders: Record<string, { vote: string; name: string | null; windows: number[] }>;
};

export type Production = {
  slot: number;
  first_slot: number;
  last_slot: number;
  network: { leader_slots: number; produced: number };
  funds: Record<string, { leader_slots: number; produced: number }>;
};

function polled<T>(url: string, everyMs: number) {
  const listeners = new Set<() => void>();
  let value: T | null = null;
  let at = 0;
  let timer: ReturnType<typeof setTimeout> | undefined;
  const schedule = () => {
    clearTimeout(timer);
    if (listeners.size && !document.hidden) timer = setTimeout(load, Math.max(0, at + everyMs - Date.now()));
  };
  async function load() {
    try {
      const res = await fetch(url);
      if (res.ok) {
        value = (await res.json()) as T;
        for (const l of listeners) l();
      }
    } catch {
      // tried again at the next turn
    }
    at = Date.now();
    schedule();
  }
  const onVisibility = () => (document.hidden ? clearTimeout(timer) : schedule());
  function subscribe(listener: () => void) {
    listeners.add(listener);
    if (listeners.size === 1) {
      document.addEventListener("visibilitychange", onVisibility);
      schedule();
    }
    return () => {
      listeners.delete(listener);
      if (listeners.size) return;
      clearTimeout(timer);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }
  return { subscribe, get: () => value };
}

const leaders = polled<Leaders>("/api/leaders", 5 * 60_000);
const production = polled<Production>("/api/blocks", 60_000);
const idle = () => () => {};

/** The leader windows of the funds' validators this epoch: null until loaded, and while `on` is false. */
export const useLeaders = (on = true) => useSyncExternalStore(on ? leaders.subscribe : idle, () => (on ? leaders.get() : null), () => null);

/** Blocks the funds' validators were due to make this epoch and made, with the network's: null until loaded. */
export const useProduction = (on = true) => useSyncExternalStore(on ? production.subscribe : idle, () => (on ? production.get() : null), () => null);
