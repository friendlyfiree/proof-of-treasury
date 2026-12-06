/** A holder's logo, or its initial when we have none. Decorative: the name is always written next to it. */
export function Logo({ src, name, size = 16, className = "" }: { src: string | null | undefined; name: string; size?: number; className?: string }) {
  const box = `inline-block shrink-0 rounded-[3px] align-middle ${className}`;
  if (!src)
    return (
      <span
        aria-hidden="true"
        className={`${box} border border-border-strong bg-muted text-center leading-none font-semibold text-muted-foreground`}
        style={{ width: size, height: size, fontSize: Math.round(size * 0.55), lineHeight: `${size - 2}px` }}
      >
        {name.replace(/^the\s+/i, "").charAt(0).toUpperCase()}
      </span>
    );
  // The address goes in data-src and LogoLoader sets it once the page has loaded, so no logo request competes with
  // the page's own files for the first paint.
  // eslint-disable-next-line @next/next/no-img-element -- 64 px PNGs, already sized
  return <img data-src={src} alt="" width={size} height={size} loading="lazy" decoding="async" className={`${box} object-contain ring-1 ring-white/15`} />;
}
