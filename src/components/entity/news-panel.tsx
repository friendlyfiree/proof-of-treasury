import { Panel } from "@/components/terminal/panel";
import { ExtLink } from "@/components/ui";
import type { News } from "@/lib/data";
import * as f from "@/lib/format";

/** Headlines from Coingecko's news that name a holder, apart from the figures: a headline never explains a number on the page. */
export function NewsPanel({ news, about, i = 0 }: { news: News | null; about: string; i?: number }) {
  if (!news) return null;
  return (
    <Panel code="NEWS" title="In the news" meta={`Coingecko news, read ${f.day(news.at)}`} credit="cg" source={["cg-news"]} i={i}>
      <ul className="divide-y divide-border">
        {news.items.map((n) => (
          <li key={n.url} className="flex items-baseline gap-3 px-4 py-2 text-[12px]">
            <span className="w-[86px] shrink-0 text-dim tabular-nums">{f.day(n.posted_at)}</span>
            <span className="min-w-0 flex-1">
              <ExtLink href={n.url} className="font-sans">
                {n.title}
              </ExtLink>
              <span className="ml-2 text-dim">{n.source_name}</span>
            </span>
          </li>
        ))}
      </ul>
      <p className="border-t border-border px-4 py-2 font-sans text-[12px] text-dim">
        Headlines that name {about}, as each outlet wrote them, newest first. They are not a reading of the figures on this page.
      </p>
    </Panel>
  );
}
