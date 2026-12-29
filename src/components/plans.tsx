import { membership } from "@/lib/membership";
import { useRef, useEffect, useState } from "react";
import { Check, Crown, ArrowUpRight, X } from "lucide-react";

const plans = [
  {
    name: "Free",
    items: [
      "10 saved alerts",
      "Charts, watchlists and scanner",
      "Paper portfolio and journal",
    ],
  },
  { name: "Premium", items: ["50 saved alerts", "All Free tools"] },
  { name: "Pro", items: ["200 saved alerts", "All Premium tools"] },
];

export function Plans() {
  const [current, setCurrent] = useState("Loading…");
  useEffect(() => {
    membership()
      .then((v) => setCurrent(v.plan))
      .catch(() => setCurrent("Unavailable"));
  }, []);
  const dialog = useRef<HTMLDialogElement>(null);
  return (
    <>
      <button
        type="button"
        onClick={() => dialog.current?.showModal()}
        className="plan-banner my-5 block w-full rounded-3xl border border-line p-5 text-left"
      >
        <span className="flex items-center justify-between gap-3">
          <span className="flex items-center gap-2 text-xl font-bold">
            <Crown className="size-5 text-accent" />
            {current}
          </span>
          <span className="rounded-full bg-surface px-3 py-1 text-xs font-medium">
            Current plan
          </span>
        </span>
        <span className="mt-5 flex items-center gap-2 text-sm font-semibold">
          Compare plans <ArrowUpRight className="size-4" />
        </span>
      </button>
      <dialog
        ref={dialog}
        aria-labelledby="plan-title"
        className="m-auto max-h-[88dvh] w-[94vw] max-w-4xl overflow-auto rounded-3xl border border-line bg-bg p-5 text-fg backdrop:bg-black/60"
      >
        <div className="flex items-center justify-between">
          <h2 id="plan-title" className="text-xl font-bold">
            Elite Pro plans
          </h2>
          <button
            type="button"
            aria-label="Close plans"
            onClick={() => dialog.current?.close()}
            className="grid size-10 place-items-center rounded-full bg-field"
          >
            <X className="size-5" />
          </button>
        </div>
        <p className="mb-4 mt-2 text-sm text-muted">
          Purchases are unavailable in this preview. Alert checks run while the
          alerts page is open.
        </p>
        <div className="grid gap-3 md:grid-cols-3">
          {plans.map((plan) => (
            <section
              key={plan.name}
              className={`rounded-2xl border bg-surface p-4 ${plan.name === current ? "border-accent" : "border-line"}`}
            >
              <h3 className="text-lg font-semibold">{plan.name}</h3>
              <p className="mb-3 text-xs font-medium text-accent">
                {plan.name === current ? "Your plan" : "Preview"}
              </p>
              <ul className="space-y-2 text-sm">
                {plan.items.map((item) => (
                  <li key={item} className="flex gap-2">
                    {plan.name === current ? (
                      <Check className="mt-0.5 size-4 shrink-0 text-up" />
                    ) : (
                      <span className="mt-2 size-1.5 shrink-0 rounded-full bg-faint" />
                    )}
                    {item}
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </div>
      </dialog>
    </>
  );
}
