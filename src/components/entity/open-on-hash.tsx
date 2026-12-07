"use client";

import { useEffect } from "react";

/** Opens the closed details that hold the element a #link points to, for browsers that do not do it themselves. */
export function OpenOnHash() {
  useEffect(() => {
    const open = () => {
      const id = decodeURIComponent(location.hash.slice(1));
      const el = id ? document.getElementById(id) : null;
      const d = el?.closest("details");
      if (el && d && !d.open) {
        d.open = true;
        el.scrollIntoView({ block: "center" });
      }
    };
    open();
    window.addEventListener("hashchange", open);
    return () => window.removeEventListener("hashchange", open);
  }, []);
  return null;
}
