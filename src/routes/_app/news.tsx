import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { getBriefing, type Headline } from "@/lib/market";
import { whenLabel } from "@/lib/format";
import { PageTitle } from "@/components/bits";

export const Route = createFileRoute("/_app/news")({ component: NewsPage });

function NewsPage() {
  const [news, setNews] = useState<Headline[] | null>(null);

  useEffect(() => {
    getBriefing().then((brief) => setNews(brief.news)).catch(() => setNews([]));
  }, []);

  return (
    <main className="rise px-5 pt-8">
      <PageTitle>News</PageTitle>
      <div className="mt-5 space-y-3">
        {news === null && Array.from({ length: 4 }).map((_, i) => <div key={i} className="h-24 animate-pulse rounded-2xl bg-field" />)}
        {news?.length === 0 && <p className="text-sm text-muted">Headlines are unavailable right now.</p>}
        {news?.map((item) => (
          <a key={item.url} href={item.url} target="_blank" rel="noreferrer" className="block rounded-2xl border border-line p-4">
            <p className="text-xs font-medium uppercase tracking-wide text-muted">{item.source}</p>
            <p className="mt-2 text-base font-semibold leading-snug">{item.title}</p>
            <p className="mt-2 text-sm text-muted">{whenLabel(item.time) || item.time || "Published time unavailable"}</p>
          </a>
        ))}
      </div>
    </main>
  );
}
