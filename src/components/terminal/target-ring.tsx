"use client";

import { usePathname } from "next/navigation";
import { useEffect } from "react";

/**
 * A panel reached through a client-side link to its anchor (WHY MSOL, the proof page's link to #why)
 * gets the same one-time ring as a direct visit. The browser only sets :target on a real fragment
 * navigation, and the router changes the address with pushState.
 */
export function TargetRing() {
  const path = usePathname();
  useEffect(() => {
    const t = setTimeout(() => {
      const id = decodeURIComponent(window.location.hash.slice(1));
      const el = id ? document.getElementById(id) : null;
      if (!el || el.matches(":target")) return;
      el.classList.remove("ring-once");
      void el.offsetWidth; // restart the animation when the same panel is opened again
      el.classList.add("ring-once");
    }, 60);
    return () => clearTimeout(t);
  }, [path]);
  return null;
}
