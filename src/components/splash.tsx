import { useEffect, useState, type ReactNode } from "react";

export function SplashGate({ children }: { children: ReactNode }) {
  const [on, setOn] = useState(true);

  useEffect(() => {
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const timer = window.setTimeout(() => setOn(false), reduce ? 350 : 1200);
    return () => window.clearTimeout(timer);
  }, []);

  return (
    <>
      {on && (
        <div className="fixed inset-0 z-50 grid place-items-center bg-bg">
          <div className="relative grid place-items-center">
            <span className="ep-glow absolute h-28 w-28 rounded-full bg-accent/30 blur-2xl" />
            <div className="ep-mark relative text-center">
              <p className="text-6xl font-bold tracking-tight text-ink">EP.</p>
              <p className="mt-3 text-sm font-medium tracking-wide text-muted">Trading Pro Elite</p>
            </div>
          </div>
        </div>
      )}
      {children}
    </>
  );
}
