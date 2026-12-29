import { createFileRoute } from "@tanstack/react-router";
import { PageTitle, fieldClass } from "@/components/bits";
import { membership, manage } from "@/lib/membership";
import { useEffect, useState } from "react";
export const Route = createFileRoute("/_app/inbox")({ component: InboxPage });
function InboxPage() {
  const [info, setInfo] = useState<Awaited<ReturnType<typeof membership>>>(),
    [rows, setRows] = useState<Awaited<ReturnType<typeof manage>>>(),
    [error, setError] = useState(""),
    [notice, setNotice] = useState("");
  useEffect(() => {
    membership()
      .then((v) => {
        setInfo(v);
        setNotice(v.body ?? "");
      })
      .catch(() => setError("Inbox unavailable."));
  }, []);
  async function update(data: Parameters<typeof manage>[0]["data"]) {
    try {
      setError("");
      setRows(await manage({ data }));
      setInfo(await membership());
    } catch {
      setError("Could not complete request. Refresh and retry.");
    }
  }
  return (
    <main className="rise mx-auto max-w-xl space-y-4 px-5 py-8">
      <PageTitle>Inbox</PageTitle>
      {error && <p role="alert">{error}</p>}
      <p className="break-words rounded-3xl border border-line bg-surface p-5">
        {info ? info.body || "No announcements." : error ? "" : "Loading…"}
      </p>
      {info?.admin && (
        <section className="space-y-4">
          <button className="primary-action" onClick={() => update({})}>
            Administration · Load latest 100 accounts
          </button>
          {rows && (
            <>
              <textarea
                aria-label="Announcement"
                className={fieldClass}
                value={notice}
                maxLength={500}
                onChange={(e) => setNotice(e.target.value)}
              />
              <button onClick={() => update({ notice })}>
                Publish to all inboxes
              </button>
              {rows.map((r) => (
                <article
                  className="rounded-xl border border-line p-4"
                  key={r.id}
                >
                  <p className="break-all">{r.email}</p>
                  {r.issue && (
                    <p className="text-xs">Latest page failure · {r.issue}</p>
                  )}
                  <select
                    className={fieldClass}
                    value={r.plan}
                    aria-label="Access plan"
                    onChange={(e) => {
                      if (confirm("Change access for " + r.email + "?"))
                        void update({ id: r.id, plan: e.target.value });
                    }}
                  >
                    {["Free", "Premium", "Pro"].map((p) => (
                      <option key={p}>{p}</option>
                    ))}
                  </select>
                  <button
                    className="mt-2"
                    onClick={() => {
                      if (confirm("Revoke sessions for " + r.email + "?"))
                        void update({ id: r.id, revoke: true });
                    }}
                  >
                    Sign out devices
                  </button>
                </article>
              ))}
            </>
          )}
        </section>
      )}
    </main>
  );
}
