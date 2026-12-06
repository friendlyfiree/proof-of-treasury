"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { keysOn, press, typingIn } from "@/lib/keys";
import { SECTIONS } from "@/lib/nav";

/**
 * F1 to F4 open the four sections, and so do the digits 1 to 4 while the single-key shortcuts are on (on Mac keyboards
 * and many laptops the F keys need fn). Only F1 to F4 lose their browser default; nothing fires while typing in a field.
 */
export function KeyShortcuts() {
  const router = useRouter();
  useEffect(() => {
    const onKey = (ev: KeyboardEvent) => {
      if (ev.defaultPrevented || ev.repeat || ev.altKey || ev.ctrlKey || ev.metaKey || ev.shiftKey || typingIn(ev.target)) return;
      const fn = /^F([1-4])$/.exec(ev.key);
      const n = fn ? Number(fn[1]) : /^[1-4]$/.test(ev.key) && keysOn() ? Number(ev.key) : 0;
      if (!n) return;
      ev.preventDefault();
      const s = SECTIONS[n - 1];
      press(s.k, () => router.push(s.href));
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [router]);
  return null;
}
