"use client";

import { useEffect } from "react";

/**
 * Logos are decorative, so they load after the page: each <img data-src> (see Logo) gets its src once the window has
 * loaded, and so does every logo a later render adds or changes.
 */
export function LogoLoader() {
  useEffect(() => {
    let watch: MutationObserver | undefined;
    const set = (img: HTMLImageElement) => {
      const src = img.dataset.src;
      if (src && img.getAttribute("src") !== src) img.src = src;
    };
    const start = () => {
      document.querySelectorAll<HTMLImageElement>("img[data-src]").forEach(set);
      watch = new MutationObserver((changes) => {
        for (const c of changes) {
          if (c.type === "attributes") set(c.target as HTMLImageElement);
          else for (const n of c.addedNodes) if (n instanceof Element) (n.matches("img[data-src]") ? [n as HTMLImageElement] : n.querySelectorAll<HTMLImageElement>("img[data-src]")).forEach(set);
        }
      });
      watch.observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ["data-src"] });
    };
    if (document.readyState === "complete") start();
    else window.addEventListener("load", start, { once: true });
    return () => {
      window.removeEventListener("load", start);
      watch?.disconnect();
    };
  }, []);
  return null;
}
