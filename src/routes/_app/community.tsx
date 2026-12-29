import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import {
  followAuthor,
  addComment,
  listComments,
  listIdeas,
  postIdea,
  reportIdea,
  toggleLike,
  type IdeaRow,
} from "@/lib/account";
import { getCandles } from "@/lib/market";
import { UNIVERSE } from "@/lib/universe";
import { PageTitle, fieldClass } from "@/components/bits";

export const Route = createFileRoute("/_app/community")({
  component: CommunityPage,
});

function CommunityPage() {
  const [tab, setTab] = useState<"For you" | "Following">("For you");
  const [all, setIdeas] = useState<IdeaRow[] | null>(null);
  const ideas =
    tab === "Following" ? (all?.filter((i) => i.following) ?? null) : all;
  const [busy, pending] = useState(false);
  const [symbol, setSymbol] = useState("XAUUSD");
  const [body, setBody] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [open, setOpen] = useState<number | null>(null);

  async function reload() {
    setIdeas(await listIdeas());
  }

  useEffect(() => {
    reload().catch(() => setError("Could not load ideas"));
  }, []);

  async function publish() {
    setError(null);
    try {
      if (busy) return;
      pending(true);
      await postIdea({ data: { symbol, body } });
      setBody("");
      await reload();
    } catch {
      setError("Could not post. Please try again.");
    } finally {
      pending(false);
    }
  }

  return (
    <main className="rise px-5 pt-8">
      <PageTitle>Community</PageTitle>
      <div className="mt-5 flex gap-2">
        {(["For you", "Following"] as const).map((item) => (
          <button
            key={item}
            type="button"
            onClick={() => setTab(item)}
            className={`h-10 rounded-full px-4 text-sm font-medium ${tab === item ? "bg-ink text-bg" : "bg-field"}`}
          >
            {item}
          </button>
        ))}
      </div>
      {
        <>
          <div className="mt-5 space-y-2 rounded-2xl border border-line p-3">
            <select
              className={fieldClass}
              value={symbol}
              onChange={(e) => setSymbol(e.target.value)}
            >
              {UNIVERSE.map((item) => (
                <option key={item.symbol} value={item.symbol}>
                  {item.symbol}
                </option>
              ))}
            </select>
            <textarea
              className={`${fieldClass} h-24 py-3`}
              placeholder="Share an idea. Not financial advice."
              value={body}
              onChange={(e) => setBody(e.target.value)}
            />
            {error && <p className="text-sm text-down">{error}</p>}
            <button
              type="button"
              disabled={busy || body.trim().length < 2}
              onClick={() => void publish()}
              className="h-11 w-full rounded-2xl bg-accent text-sm font-medium text-bg"
            >
              Post
            </button>
          </div>
          <div className="mt-4 space-y-3">
            {ideas === null && (
              <div className="h-40 animate-pulse rounded-2xl bg-field" />
            )}
            {ideas?.length === 0 && (
              <p className="text-sm text-muted">
                {tab === "Following"
                  ? "Follow authors from For you to see their latest ideas."
                  : "No ideas yet. Post the first one."}
              </p>
            )}
            {ideas?.map((idea) => (
              <article
                key={idea.id}
                className="rounded-3xl border border-line p-4"
              >
                <div className="flex items-center gap-3">
                  <span className="grid h-10 w-10 place-items-center rounded-full bg-ink text-xs font-semibold text-bg">
                    {idea.author.slice(0, 2).toUpperCase()}
                  </span>
                  <span>
                    <span className="block text-sm font-semibold">
                      {idea.author}
                    </span>
                    <span className="block text-sm text-muted">
                      {idea.body}
                    </span>
                  </span>
                </div>
                <Spark symbol={idea.symbol} />
                <p className="mt-2 text-sm font-medium">{idea.symbol}</p>
                <div className="mt-3 flex gap-3 text-sm">
                  {!idea.mine && (
                    <button
                      type="button"
                      onClick={() =>
                        void followAuthor({
                          data: { idea: idea.id, follow: !idea.following },
                        })
                          .then(reload)
                          .catch(() => setError("Could not update following."))
                      }
                    >
                      {idea.following ? "Unfollow" : "Follow"}
                    </button>
                  )}
                  <button
                    type="button"
                    className={idea.liked ? "font-semibold text-accent" : ""}
                    onClick={() =>
                      void toggleLike({ data: idea.id })
                        .then(reload)
                        .catch(() => setError("Could not update like."))
                    }
                  >
                    Like {idea.likes}
                  </button>
                  <button
                    type="button"
                    onClick={() => setOpen(open === idea.id ? null : idea.id)}
                  >
                    Comment {idea.comments}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const reason = window.prompt(
                        "Why are you reporting this idea?",
                      );
                      if (!reason) return;
                      void reportIdea({ data: { id: idea.id, reason } })
                        .then(() => setError(null))
                        .catch(() => setError("Could not report"));
                    }}
                  >
                    Report
                  </button>
                </div>
                {open === idea.id && <Comments id={idea.id} onDone={reload} />}
              </article>
            ))}
          </div>
        </>
      }
    </main>
  );
}

function Spark({ symbol }: { symbol: string }) {
  const [d, setD] = useState("");
  useEffect(() => {
    let cancel = false;
    setD("");
    getCandles({ data: { symbol, frame: "5m" } })
      .then((result) => {
        if (cancel || result.bars.length < 2) return;
        const bars = result.bars.slice(-40);
        const closes = bars.map((bar) => bar.close);
        const min = Math.min(...closes);
        const max = Math.max(...closes);
        const span = max - min || 1;
        const pts = closes.map((close, i) => {
          const x = (i / (closes.length - 1)) * 280;
          const y = 70 - ((close - min) / span) * 60;
          return `${x},${y}`;
        });
        setD(pts.join(" "));
      })
      .catch(() => undefined);
    return () => {
      cancel = true;
    };
  }, [symbol]);
  return (
    <Link
      to="/chart"
      search={{ symbol }}
      className="mt-3 block rounded-xl border border-line p-2"
    >
      {d ? (
        <svg
          viewBox="0 0 280 80"
          className="h-20 w-full text-accent"
          aria-hidden
        >
          <polyline
            fill="none"
            stroke="currentColor"
            strokeWidth="1.5"
            points={d}
          />
        </svg>
      ) : (
        <p className="grid h-20 place-items-center text-xs text-muted">
          Snapshot unavailable
        </p>
      )}
      <span className="flex justify-between text-xs text-muted">
        <span>5m snapshot</span>
        <span className="font-medium text-accent">Open chart</span>
      </span>
    </Link>
  );
}

function Comments({ id, onDone }: { id: number; onDone: () => Promise<void> }) {
  const [rows, setRows] = useState<
    { id: number; author: string; body: string }[]
  >([]);
  const [failed, fail] = useState(false),
    [sending, send] = useState(false);
  const [text, setText] = useState("");
  useEffect(() => {
    listComments({ data: id })
      .then(setRows)
      .catch(() => fail(true));
  }, [id]);
  return (
    <div className="mt-3 space-y-2">
      {failed && <p role="alert">Could not update comments.</p>}
      {rows.map((row) => (
        <p key={row.id} className="text-sm">
          <span className="font-semibold">{row.author}</span> {row.body}
        </p>
      ))}
      <div className="flex gap-2">
        <input
          className={fieldClass}
          value={text}
          placeholder="Comment"
          onChange={(e) => setText(e.target.value)}
        />
        <button
          type="button"
          className="h-12 rounded-2xl bg-ink px-4 text-sm text-bg"
          onClick={() => {
            if (sending || !text.trim()) return;
            send(true);
            fail(false);
            void addComment({ data: { id, body: text } })
              .then(async () => {
                setText("");
                setRows(await listComments({ data: id }));
                await onDone();
              })
              .catch(() => fail(true))
              .finally(() => send(false));
          }}
        >
          Send
        </button>
      </div>
    </div>
  );
}
