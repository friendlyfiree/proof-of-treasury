import { etfStaking, onchainEntity, read, rows } from "@/lib/data";
import type { MonFund, MonList } from "@/lib/etf-live";
import { rowLogo } from "@/lib/logos";
import { receipt } from "@/lib/receipt";

/**
 * What the SOL ETF monitor re-reads: every address VERIFY LIVE reads for each SOL ETF, the daily read's total and time,
 * epoch start times and what the funds' stake earned in the last completed epoch. Built once per deploy.
 */
let list: MonList | null = null;
export function monitorList(): MonList {
  if (list) return list;
  const funds: MonFund[] = rows()
    .filter((r) => r.kind === "etf")
    .flatMap((r) => {
      const s = receipt(r.id)?.sections.find((x) => x.check?.chain === "solana");
      const at = r.registry_id ? onchainEntity(r.registry_id)?.fetched_at : null;
      return s?.check && at ? [{ id: r.id, ticker: r.ticker ?? r.name, name: r.name, logo: rowLogo(r), total: s.total, read_at: at, addresses: s.check.addresses }] : [];
    })
    .sort((a, b) => b.total - a.total);
  list = { epochs: read<Record<string, number>>("onchain/epoch-times.json") ?? {}, earned: etfStaking(), funds };
  return list;
}

/** The rows the page renders before the list arrives: no addresses, only how many. */
export const monitorRows = () => monitorList().funds.map(({ addresses, ...f }) => ({ ...f, n: addresses.length }));
