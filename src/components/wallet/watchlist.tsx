"use client";

import { useCallback, useEffect, useState } from "react";

// Watchlist kept in this browser. "seen" stores the figures from the last profile visit,
// so the profile can show what changed since then.

const KEY = "pot-watch";
const EVENT = "pot-watch-change";

export type Seen = { d: number | null; o: number | null; at: string };
type Store = { ids: string[]; seen: Record<string, Seen> };

function load(): Store {
  try {
    const s = JSON.parse(localStorage.getItem(KEY) ?? "") as Store;
    return { ids: Array.isArray(s.ids) ? s.ids : [], seen: s.seen ?? {} };
  } catch {
    return { ids: [], seen: {} };
  }
}

function save(s: Store) {
  try {
    localStorage.setItem(KEY, JSON.stringify(s));
  } catch {
    /* storage blocked: the list just lasts for this page */
  }
  window.dispatchEvent(new Event(EVENT));
}

export function useWatchlist() {
  const [store, setStore] = useState<Store>({ ids: [], seen: {} });
  const [ready, setReady] = useState(false);

  useEffect(() => {
    const sync = () => setStore(load());
    sync();
    setReady(true);
    window.addEventListener(EVENT, sync);
    window.addEventListener("storage", sync);
    return () => {
      window.removeEventListener(EVENT, sync);
      window.removeEventListener("storage", sync);
    };
  }, []);

  const toggle = useCallback((id: string) => {
    const s = load();
    s.ids = s.ids.includes(id) ? s.ids.filter((x) => x !== id) : [...s.ids, id];
    save(s);
  }, []);

  const markSeen = useCallback((values: Record<string, Seen>) => {
    const s = load();
    save({ ...s, seen: { ...s.seen, ...values } });
  }, []);

  return { ids: store.ids, seen: store.seen, ready, toggle, markSeen };
}

export function WatchStar({ id, label = false }: { id: string; label?: boolean }) {
  const { ids, toggle, ready } = useWatchlist();
  const on = ids.includes(id);
  return (
    <button
      type="button"
      onClick={() => toggle(id)}
      aria-pressed={on}
      aria-label={on ? "Remove from watchlist" : "Add to watchlist"}
      title={on ? "Remove from watchlist" : "Add to watchlist"}
      className={`inline-flex items-center gap-1.5 border px-1.5 py-px text-[10px] font-medium uppercase tracking-wider transition-colors ${
        on ? "border-accent/50 bg-accent-soft text-accent" : "border-border-strong text-muted-foreground hover:border-accent hover:text-accent"
      } ${ready ? "" : "invisible"}`}
    >
      <span aria-hidden="true">{on ? "★" : "☆"}</span>
      {label ? (on ? "Watching" : "Watch") : null}
    </button>
  );
}
