"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { SECTIONS } from "@/lib/nav";

/** The four sections. sections: the tab each holder page belongs under, by entity id. */
export function FnNav({ sections }: { sections: Record<string, string> }) {
  const path = usePathname();
  const entity = path.startsWith("/entity/") || path.startsWith("/receipt/") ? (sections[path.split("/")[2]] ?? "/etfs") : null;
  return (
    <nav aria-label="Sections" className="flex h-full items-stretch gap-4 sm:gap-6">
      {SECTIONS.map((it) => {
        const active = it.href === path || (it.href !== "/" && path.startsWith(it.href)) || it.href === entity;
        return (
          <Link
            key={it.k}
            href={it.href}
            title={`${it.name} (${it.k})`}
            aria-current={active ? "page" : undefined}
            className={`relative flex items-center text-sm transition-colors duration-[var(--dur-ui)] ${
              active ? "text-foreground after:absolute after:inset-x-0 after:bottom-0 after:h-0.5 after:bg-accent" : "text-muted-foreground hover:text-foreground"
            }`}
          >
            {it.label}
          </Link>
        );
      })}
    </nav>
  );
}
