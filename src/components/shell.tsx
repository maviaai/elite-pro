import { Link, useRouterState } from "@tanstack/react-router";
import { useState, type ReactNode } from "react";
import {
  BarChart3,
  Bell,
  BookOpen,
  Calculator,
  CandlestickChart,
  Compass,
  HelpCircle,
  Home,
  Inbox,
  Menu,
  Newspaper,
  Settings,
  Star,
  UserRound,
  Users,
  X,
} from "lucide-react";
import { signOut } from "@/lib/auth/client";
import { useTheme, type ThemeChoice } from "@/lib/theme";

const DOCK = [
  { to: "/", label: "Home", icon: Home },
  { to: "/explore", label: "Markets", icon: Compass },
  { to: "/chart", label: "Charts", icon: CandlestickChart, center: true },
  { to: "/news", label: "News", icon: Newspaper },
  { to: "/profile", label: "Profile", icon: UserRound },
] as const;

export function Shell({ children }: { children: ReactNode }) {
  const path = useRouterState({ select: (state) => state.location.pathname });
  const [menu, setMenu] = useState(false);
  const { choice, setChoice } = useTheme();

  const chart = path === "/chart";

  return (
    <div className={chart ? "flex h-dvh flex-col overflow-hidden bg-bg text-fg" : "min-h-screen bg-bg text-fg"}>
      <div className={chart ? "relative min-h-0 flex-1" : "mx-auto min-h-screen w-full max-w-lg pb-28 lg:max-w-5xl lg:px-6"}>
        {children}
      </div>
      {chart ? (
        <nav className="px-3 pb-[max(0.45rem,env(safe-area-inset-bottom))]" aria-label="Primary">
          <div className="mx-auto grid max-w-lg grid-cols-5 rounded-[28px] border border-line bg-bg px-1 py-1 shadow-[var(--shadow-dock)]">
            {DOCK.map((item) => {
              const on = item.to === "/chart";
              const Icon = item.to === "/explore" ? BarChart3 : item.icon;
              return (
                <Link
                  key={item.to}
                  to={item.to}
                  search={"center" in item && item.center ? { symbol: "XAUUSD" } : undefined}
                  aria-label={item.label}
                  aria-current={on ? "page" : undefined}
                  className="flex flex-col items-center gap-0.5 py-1 text-[11px] font-medium"
                >
                  <span className={`grid h-9 w-9 place-items-center rounded-full ${on ? "bg-accent-soft text-accent" : "text-fg"}`}>
                    <Icon className="h-5 w-5" strokeWidth={on ? 2.2 : 1.8} />
                  </span>
                  <span className={on ? "text-accent" : "text-fg"}>{item.label}</span>
                  <span className={`mt-0.5 h-0.5 w-8 rounded-full ${on ? "bg-accent" : "bg-transparent"}`} />
                </Link>
              );
            })}
          </div>
        </nav>
      ) : (
      <nav className="fixed inset-x-0 bottom-4 z-30 flex justify-center px-4" aria-label="Primary">
        <div className="flex items-center gap-1 rounded-full border border-line bg-bg px-2 py-1.5 shadow-[var(--shadow-dock)]">
          <button
            type="button"
            aria-label="Menu"
            aria-expanded={menu}
            onClick={() => setMenu(true)}
            className="grid h-11 w-11 place-items-center rounded-full bg-accent-soft text-accent"
          >
            <Menu className="h-5 w-5" strokeWidth={2} />
          </button>
          {DOCK.map((item) => {
            const on = item.to === "/" ? path === "/" : path === item.to || path.startsWith(`${item.to}/`);
            const Icon = item.icon;
            if ("center" in item && item.center) {
              return (
                <Link key={item.to} to="/chart" search={{ symbol: "XAUUSD" }} aria-label={item.label} aria-current={on ? "page" : undefined} className="grid h-12 w-12 place-items-center rounded-full bg-accent text-bg">
                  <Icon className="h-5 w-5" strokeWidth={2.2} />
                </Link>
              );
            }
            return (
              <Link
                key={item.to}
                to={item.to}
                aria-label={item.label}
                aria-current={on ? "page" : undefined}
                className={`grid h-11 w-11 place-items-center rounded-full ${on ? "bg-accent-soft text-accent" : "text-fg"}`}
              >
                <Icon className="h-5 w-5" strokeWidth={1.8} />
              </Link>
            );
          })}
        </div>
      </nav>
      )}
      {menu && (
        <div className="fixed inset-0 z-40 bg-bg">
          <div className="mx-auto flex h-full w-full max-w-lg flex-col px-5 py-6 lg:max-w-5xl">
            <div className="flex items-center justify-between">
              <p className="text-2xl font-semibold">Menu</p>
              <button type="button" aria-label="Close menu" onClick={() => setMenu(false)} className="grid h-11 w-11 place-items-center rounded-full bg-field">
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="mt-6 space-y-6 overflow-y-auto">
              <div className="grid grid-cols-3 gap-2">
                {(["light", "dark", "system"] as ThemeChoice[]).map((item) => (
                  <button
                    key={item}
                    type="button"
                    onClick={() => setChoice(item)}
                    className={`h-11 rounded-2xl text-sm capitalize ${choice === item ? "bg-accent text-[#1a1814]" : "bg-field"}`}
                  >
                    {item}
                  </button>
                ))}
              </div>
              <MenuGroup title="Desk" onPick={() => setMenu(false)} items={[
                { to: "/", label: "Home", icon: Home },
                { to: "/explore", label: "Markets", icon: Compass },
                { to: "/chart", label: "Charts", icon: CandlestickChart, search: { symbol: "XAUUSD" } },
                { to: "/news", label: "News", icon: Newspaper },
                { to: "/community", label: "Community", icon: Users },
              ]} />
              <MenuGroup title="Account" onPick={() => setMenu(false)} items={[
                { to: "/profile", label: "Profile", icon: UserRound },
                { to: "/alerts", label: "Price alerts", icon: Bell },
                { to: "/journal", label: "Trade journal", icon: BookOpen },
                { to: "/risk", label: "Risk calculator", icon: Calculator },
                { to: "/inbox", label: "Inbox", icon: Inbox },
                { to: "/settings", label: "Settings", icon: Settings },
                { to: "/help", label: "Help center", icon: HelpCircle },
              ]} />
              <button
                type="button"
                className="h-12 w-full rounded-2xl bg-ink text-sm font-medium text-bg"
                onClick={() => { void signOut("/login"); }}
              >
                Log out
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function MenuGroup({
  title,
  items,
  onPick,
}: {
  title: string;
  onPick: () => void;
  items: { to: "/" | "/explore" | "/chart" | "/news" | "/community" | "/profile" | "/alerts" | "/journal" | "/risk" | "/inbox" | "/settings" | "/help"; label: string; icon: typeof Star; search?: { symbol: string } }[];
}) {
  return (
    <section>
      <p className="text-xs font-medium uppercase tracking-wide text-muted">{title}</p>
      <div className="mt-2 overflow-hidden rounded-2xl border border-line">
        {items.map((item) => {
          const Icon = item.icon;
          return (
            <Link key={item.to} to={item.to} search={item.search} onClick={onPick} className="flex h-12 items-center gap-3 border-b border-line px-3 text-sm last:border-b-0">
              <Icon className="h-4 w-4 text-muted" />
              {item.label}
            </Link>
          );
        })}
      </div>
    </section>
  );
}
