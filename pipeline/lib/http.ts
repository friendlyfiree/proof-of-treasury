// fetch with a time limit, retried with backoff on 429, 5xx and no answer.
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

export async function fetchRetry(url: string, init: RequestInit = {}, { timeoutMs = 30_000, tries = 4 } = {}): Promise<Response> {
  for (let attempt = 1; ; attempt++) {
    const res = await fetch(url, { ...init, signal: AbortSignal.timeout(timeoutMs) }).catch((err: Error) => err);
    const retry = res instanceof Error || res.status === 429 || res.status >= 500;
    if (!retry || attempt >= tries) {
      // the host only: a URL can carry a key
      if (res instanceof Error) throw new Error(`No answer from ${new URL(url).host} (${res.name})`);
      return res;
    }
    const after = res instanceof Error ? 0 : Number(res.headers.get("retry-after"));
    await sleep(after > 0 ? Math.min(after, 60) * 1000 : 1500 * 2 ** (attempt - 1));
  }
}
