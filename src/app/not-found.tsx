import Link from "next/link";
import { Panel } from "@/components/terminal/panel";

export const metadata = { title: "Page not found" };

const SECTIONS = [
  ["F1", "Live", "/"],
  ["F2", "ETFs", "/etfs"],
  ["F3", "Treasuries", "/treasuries"],
  ["F4", "Staking", "/staking"],
] as const;

/** An address the site does not have, in the site's own look, with the ways back in. */
export default function NotFound() {
  return (
    <Panel code="404" title="No page at this address">
      <div className="space-y-3 px-4 py-4">
        <p className="font-sans text-[13px] text-muted-foreground">The link may be old or mistyped. Type a ticker in the command line above, such as BSOL or HSDT, or open a section. Press ? for every key and command.</p>
        <ul className="flex flex-wrap gap-2 text-[12px] tracking-wider uppercase">
          {SECTIONS.map(([key, label, href]) => (
            <li key={href}>
              <Link href={href} className="flex items-center gap-2 border border-border px-2 py-1 hover:border-accent hover:text-accent">
                <span className="text-accent">{key}</span>
                {label}
              </Link>
            </li>
          ))}
          <li>
            <Link href="/methodology" className="flex items-center border border-border px-2 py-1 hover:border-accent hover:text-accent">
              Methodology
            </Link>
          </li>
        </ul>
      </div>
    </Panel>
  );
}
