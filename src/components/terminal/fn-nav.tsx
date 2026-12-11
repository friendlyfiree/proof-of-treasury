"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { press, usePressed } from "@/lib/keys";
import { SECTIONS } from "@/lib/nav";

/** sections: the nav item each holder page belongs under, by entity id */
export function FnNav({ sections }: { sections: Record<string, string> }) {
  const path = usePathname();
  const router = useRouter();
  const down = usePressed();
  const entity = path.startsWith("/entity/") ? (sections[path.split("/")[2]] ?? "/etfs") : null;
  return (
    <nav aria-label="Sections" className="flex h-8 items-stretch overflow-x-auto border-b border-border bg-card text-[12px] [scrollbar-width:none]">
      {SECTIONS.map((it, i) => {
        const active = it.href === path || (it.href !== "/" && path.startsWith(it.href)) || it.href === entity;
        const pressed = down === it.k;
        return (
          <Link
            key={it.k}
            href={it.href}
            aria-current={active ? "page" : undefined}
            aria-keyshortcuts={`${it.k} ${i + 1}`}
            onClick={(e) => {
              // a plain click shows the key pressed first, like F1 to F4; a click that opens a new tab or window does not wait
              if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
              e.preventDefault();
              press(it.k, () => router.push(it.href));
            }}
            className={`flex shrink-0 items-center gap-1 border-r border-border px-1.5 tracking-wider transition-colors sm:gap-2 sm:px-3 ${
              active || pressed ? "bg-accent-soft text-accent" : "text-muted-foreground hover:bg-muted hover:text-foreground"
            }`}
          >
            <span
              className={`px-1 text-[12px] font-semibold transition-transform ${pressed ? "translate-y-px bg-accent text-accent-foreground shadow-[inset_0_1px_0_rgba(0,0,0,0.35)]" : active ? "bg-accent text-accent-foreground" : "bg-[#1b2027] text-link"}`}
            >
              {it.k}
            </span>
            {it.label}
          </Link>
        );
      })}
    </nav>
  );
}
