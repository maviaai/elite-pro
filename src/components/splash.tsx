import type { ReactNode } from "react";

// The session gate already owns startup loading. Never cover a ready page.
export function SplashGate({ children }: { children: ReactNode }) {
  return <>{children}</>;
}
