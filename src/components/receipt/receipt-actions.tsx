"use client";

import Link from "next/link";
import { useState } from "react";

const btn = "flex h-10 items-center border border-border-strong bg-background/60 px-4 text-[12px] tracking-wider hover:border-accent hover:text-accent";

/** Share, copy, download and print again. The receipt prints without any of this: the animation is CSS. */
export function ReceiptActions({ url, text, card, back }: { url: string; text: string; card: string; back: string }) {
  const [copied, setCopied] = useState(false);
  const again = () => {
    const el = document.querySelector("[data-receipt]");
    if (!el) return;
    el.classList.remove("rc-print");
    void (el as HTMLElement).offsetWidth; // restart the CSS animations
    el.classList.add("rc-print");
  };
  return (
    <div className="flex flex-wrap gap-2.5">
      <a
        href={`https://x.com/intent/post?text=${encodeURIComponent(text)}&url=${encodeURIComponent(url)}`}
        target="_blank"
        rel="noopener noreferrer"
        className="flex h-10 items-center bg-accent px-4 text-[12px] font-semibold tracking-wider text-accent-foreground hover:brightness-110"
      >
        SHARE ON X
      </a>
      <button
        type="button"
        className={btn}
        onClick={() =>
          navigator.clipboard?.writeText(url).then(() => {
            setCopied(true);
            setTimeout(() => setCopied(false), 1600);
          })
        }
      >
        {copied ? "COPIED" : "COPY LINK"}
      </button>
      <a href={card} download className={btn}>
        DOWNLOAD CARD
      </a>
      <button type="button" className={btn} onClick={again}>
        PRINT AGAIN
      </button>
      <Link href={back} className={btn}>
        ALL ADDRESSES &rarr;
      </Link>
    </div>
  );
}
