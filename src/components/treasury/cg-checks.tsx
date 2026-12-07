import { purchaseChecks } from "@/lib/data";
import * as f from "@/lib/format";

/** One line under the filings: how many Coingecko trades the pipeline read and how many it had to value or correct. */
export function CgChecks() {
  const c = purchaseChecks();
  if (!c) return null;
  return (
    <p className="border-t border-border px-3 py-1.5 text-[12px] text-muted-foreground">
      <span className="tabular-nums">{f.num(c.trades)}</span> Coingecko trades read: <span className="tabular-nums">{f.num(c.filled)}</span> valued at
      that day&apos;s price where Coingecko gives no value, <span className="tabular-nums">{f.num(c.replaced)}</span> replaced for being more than 2x off it.
    </p>
  );
}
