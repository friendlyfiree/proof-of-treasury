import Link from "next/link";
import { Stamp } from "@/components/stamp";

export const metadata = { title: "Not found" };

/** A void receipt: nothing was printed for this address. */
export default function NotFound() {
  return (
    <div className="mx-auto flex max-w-md flex-col items-center py-10">
      <div className="paper torn-bottom w-full bg-paper px-6 pt-6 pb-12 font-mono text-xs leading-[1.6] text-paper-ink">
        <p className="text-center font-serif text-lg font-semibold">Proof of Treasury</p>
        <p className="text-center text-paper-dim">Receipt No. 404</p>
        <div className="rule my-3" />
        <div className="flex items-baseline gap-2">
          <span>Page requested</span>
          <span className="min-w-3 flex-1 translate-y-[-3px] border-b border-dotted border-paper-rule" aria-hidden="true" />
          <span>none found</span>
        </div>
        <div className="flex items-baseline gap-2">
          <span>Addresses read</span>
          <span className="min-w-3 flex-1 translate-y-[-3px] border-b border-dotted border-paper-rule" aria-hidden="true" />
          <span className="tabular-nums">0</span>
        </div>
        <div className="relative flex justify-center py-6">
          <Stamp kind="void" size="lg" paper />
        </div>
        <p className="text-center text-paper-dim">This link prints nothing. The holder may have a new address on the site.</p>
      </div>
      <nav className="mt-8 flex gap-6 text-sm" aria-label="Where to go">
        <Link href="/" className="underline decoration-border-strong underline-offset-4 hover:text-accent hover:decoration-accent">
          Live
        </Link>
        <Link href="/etfs" className="underline decoration-border-strong underline-offset-4 hover:text-accent hover:decoration-accent">
          ETFs
        </Link>
        <Link href="/treasuries" className="underline decoration-border-strong underline-offset-4 hover:text-accent hover:decoration-accent">
          Treasuries
        </Link>
      </nav>
    </div>
  );
}
