"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { SECTIONS } from "@/lib/nav";

/** sections: the nav item each holder page belongs under, by entity id */
export function FnNav({ sections }: { sections: Record<string, string> }) {
  const path = usePathname();
  const entity = path.startsWith("/entity/") ? (sections[path.split("/")[2]] ?? "/etfs") : null;
  return (
    <nav aria-label="Sections" className="flex h-8 items-stretch overflow-x-auto border-b border-border bg-card text-[12px] [scrollbar-width:none]">
      {SECTIONS.map((it) => {
        const active = it.href === path || (it.href !== "/" && path.startsWith(it.href)) || it.href === entity;
        return (
          <Link
            key={it.k}
            href={it.href}
            aria-current={active ? "page" : undefined}
            className={`flex shrink-0 items-center gap-2 border-r border-border px-3 tracking-wider transition-colors ${
              active ? "bg-accent-soft text-accent" : "text-muted-foreground hover:bg-muted hover:text-foreground"
            }`}
          >
            <span className={`px-1 text-[12px] font-semibold ${active ? "bg-accent text-accent-foreground" : "bg-[#1b2027] text-link"}`}>{it.k}</span>
            {it.label}
          </Link>
        );
      })}
    </nav>
  );
}
