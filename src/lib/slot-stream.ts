import { useSyncExternalStore } from "react";

// The newest Solana slot, shared by everything on the page that shows it: a WebSocket slotSubscribe on a public
// endpoint that accepts browsers (Solana's own public endpoint refuses them), getSlot over HTTP every 2 s while
// the socket is down, and nothing at all while the tab is hidden or nothing on the page needs it.
const WS_URL = "wss://solana-rpc.publicnode.com";
const HTTP_URLS = ["https://solana-rpc.publicnode.com", "/api/rpc"];
const POLL_MS = 2_000;
const RETRY_MS = 30_000; // on HTTP, the socket is tried again after this long
const SILENT_MS = 10_000; // a socket that brings no slot for this long counts as down
// the site's proxy allows 60 calls a minute per visitor and the SOL ETF monitor needs 18 a read: the slot takes at most 10
const PROXY_MS = 6_000;
let proxyAt = 0;

const listeners = new Set<() => void>();
let slot: number | null = null;
let ws: WebSocket | null = null;
let poll: ReturnType<typeof setInterval> | undefined;
let retry: ReturnType<typeof setTimeout> | undefined;
let silent: ReturnType<typeof setTimeout> | undefined;

function publish(s: number) {
  if (slot !== null && s <= slot) return;
  slot = s;
  for (const l of listeners) l();
}

async function pollOnce() {
  for (const url of HTTP_URLS) {
    if (url.startsWith("/")) {
      if (Date.now() - proxyAt < PROXY_MS) return;
      proxyAt = Date.now();
    }
    try {
      const body = JSON.stringify({ jsonrpc: "2.0", id: 1, method: "getSlot", params: [{ commitment: "processed" }] });
      const res = await fetch(url, { method: "POST", headers: { "content-type": "application/json" }, body, signal: AbortSignal.timeout(4_000) });
      const j = (await res.json()) as { result?: unknown };
      if (typeof j.result === "number") return publish(j.result);
    } catch {
      // the next endpoint
    }
  }
}

function stopPolling() {
  clearInterval(poll);
  poll = undefined;
}

function closeSocket() {
  clearTimeout(silent);
  if (!ws) return;
  ws.onopen = ws.onmessage = ws.onerror = ws.onclose = null;
  ws.close();
  ws = null;
}

function socketDown() {
  closeSocket();
  if (!listeners.size || document.hidden) return;
  if (poll === undefined) {
    void pollOnce();
    poll = setInterval(pollOnce, POLL_MS);
  }
  clearTimeout(retry);
  retry = setTimeout(openSocket, RETRY_MS);
}

function armSilent() {
  clearTimeout(silent);
  silent = setTimeout(socketDown, SILENT_MS);
}

function openSocket() {
  if (ws || !listeners.size || document.hidden) return;
  try {
    ws = new WebSocket(WS_URL);
  } catch {
    return socketDown();
  }
  const s = ws;
  s.onopen = () => s.send(JSON.stringify({ jsonrpc: "2.0", id: 1, method: "slotSubscribe" }));
  s.onmessage = (m) => {
    const j = JSON.parse(String(m.data)) as { method?: string; params?: { result?: { slot?: unknown } } };
    const n = j.params?.result?.slot;
    if (j.method !== "slotNotification" || typeof n !== "number") return;
    publish(n);
    stopPolling();
    clearTimeout(retry);
    armSilent();
  };
  s.onerror = s.onclose = socketDown;
  armSilent(); // also catches a socket that never opens
}

function stop() {
  clearTimeout(retry);
  stopPolling();
  closeSocket();
}

const onVisibility = () => (document.hidden ? stop() : openSocket());

function subscribe(listener: () => void) {
  listeners.add(listener);
  if (listeners.size === 1) {
    document.addEventListener("visibilitychange", onVisibility);
    openSocket();
  }
  return () => {
    listeners.delete(listener);
    if (listeners.size) return;
    document.removeEventListener("visibilitychange", onVisibility);
    stop();
  };
}

const off = () => {};
const idle = () => off;

/** The newest slot on Solana mainnet: null on the server, while hydrating, before the first slot, and when not `on`. */
export function useSlot(on = true): number | null {
  return useSyncExternalStore(on ? subscribe : idle, () => (on ? slot : null), () => null);
}
