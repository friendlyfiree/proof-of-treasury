/**
 * Runs cb a moment after the page has loaded, so a first API call never holds up the first paint.
 * Returns a cancel function for an effect's cleanup.
 */
export function afterLoad(cb: () => void, delay = 1000): () => void {
  let t: ReturnType<typeof setTimeout> | undefined;
  const go = () => {
    t = setTimeout(cb, delay);
  };
  if (document.readyState === "complete") go();
  else window.addEventListener("load", go, { once: true });
  return () => {
    window.removeEventListener("load", go);
    clearTimeout(t);
  };
}
