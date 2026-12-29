import { Link, useRouterState } from "@tanstack/react-router";
import { useEffect, useRef, useState, type ReactNode } from "react";
import {
  Bell,
  BookOpen,
  Calculator,
  CandlestickChart,
  Compass,
  HelpCircle,
  Bookmark,
  Inbox,
  LogOut,
  Menu,
  Moon,
  Newspaper,
  Settings,
  Sun,
  UserRound,
  Users,
  X,
  type LucideIcon,
} from "lucide-react";
import { signOut, authEnabled } from "@/lib/auth/client";
import { useTheme, type ThemeChoice } from "@/lib/theme";
import { useCurrentUser } from "@/lib/auth/use-current-user";

type Destination =
  | "/"
  | "/explore"
  | "/chart"
  | "/news"
  | "/community"
  | "/profile"
  | "/alerts"
  | "/journal"
  | "/paper"
  | "/risk"
  | "/inbox"
  | "/settings"
  | "/help";
type NavItem = {
  to: Destination;
  label: string;
  icon: LucideIcon;
  search?: { symbol: string };
};

const DESK: NavItem[] = [
  { to: "/", label: "Watchlist", icon: Bookmark },
  { to: "/explore", label: "Markets", icon: Compass },
  {
    to: "/chart",
    label: "Charts",
    icon: CandlestickChart,
    search: { symbol: "XAUUSD" },
  },
  { to: "/news", label: "News", icon: Newspaper },
  { to: "/community", label: "Community", icon: Users },
];
const TOOLS: NavItem[] = [
  { to: "/paper", label: "Paper trading", icon: CandlestickChart },
  { to: "/alerts", label: "Price alerts", icon: Bell },
  { to: "/journal", label: "Trade journal", icon: BookOpen },
  { to: "/risk", label: "Risk calculator", icon: Calculator },
];
const ACCOUNT: NavItem[] = [
  { to: "/profile", label: "Profile", icon: UserRound },
  { to: "/inbox", label: "Inbox", icon: Inbox },
  { to: "/settings", label: "Settings", icon: Settings },
  { to: "/help", label: "Help center", icon: HelpCircle },
];
const DOCK = [
  DESK[0],
  { ...DESK[2], label: "Chart" },
  { ...DESK[1], label: "Explore" },
  DESK[4],
];

function Brand() {
  return (
    <Link to="/" className="flex min-w-0 items-center gap-3">
      <span className="flex size-7 shrink-0 items-center justify-center rounded-xl bg-accent text-bg shadow-sm">
        <img src="/__grok/icon-192.png" className="size-7" alt="" />
      </span>
      <span className="min-w-0">
        <span className="block text-base font-bold tracking-tight">
          Elite Pro Trading
        </span>
      </span>
    </Link>
  );
}

function NavGroup({
  title,
  items,
  path,
  onPick,
}: {
  title: string;
  items: NavItem[];
  path: string;
  onPick?: () => void;
}) {
  return (
    <section className="space-y-1">
      <h2 className="px-3 pb-1 text-[11px] font-semibold uppercase tracking-[.11em] text-muted">
        {title}
      </h2>
      {items.map(({ to, label, icon: Icon, search }) => {
        const active = path === to;
        return (
          <Link
            key={to}
            to={to}
            search={search}
            onClick={onPick}
            aria-current={active ? "page" : undefined}
            className={`flex min-h-11 items-center gap-3 rounded-xl px-3 text-sm font-medium transition-colors ${active ? "bg-accent-soft text-accent" : "text-muted hover:bg-field hover:text-fg"}`}
          >
            <Icon className="size-[18px] shrink-0" />
            {label}
          </Link>
        );
      })}
    </section>
  );
}
function ThemeButtons() {
  const { choice, setChoice } = useTheme();
  return (
    <div
      className="grid grid-cols-3 gap-1 rounded-xl border border-line bg-bg p-1"
      aria-label="Appearance"
    >
      {(["light", "dark", "system"] as ThemeChoice[]).map((theme) => (
        <button
          type="button"
          key={theme}
          onClick={() => setChoice(theme)}
          aria-pressed={theme === choice}
          className={`rounded-lg px-1 py-2 text-xs capitalize ${theme === choice ? "bg-accent-soft font-semibold text-accent" : "text-muted hover:text-fg"}`}
        >
          {theme}
        </button>
      ))}
    </div>
  );
}
export function Shell({ children }: { children: ReactNode }) {
  const path = useRouterState({ select: (state) => state.location.pathname });
  const user = useCurrentUser();
  const { resolved, setChoice } = useTheme();
  const [offline, setOffline] = useState(false);
  useEffect(() => {
    const check = () => setOffline(!navigator.onLine);
    check();
    window.addEventListener("online", check);
    window.addEventListener("offline", check);
    return () => {
      window.removeEventListener("online", check);
      window.removeEventListener("offline", check);
    };
  }, []);
  const [menu, setMenu] = useState(false);
  const [logoutError, setLogoutError] = useState("");
  const [loggingOut, setLoggingOut] = useState(false);
  const dialog = useRef<HTMLDialogElement>(null);
  const chart = path === "/chart";
  useEffect(() => {
    setMenu(false);
  }, [path]);
  useEffect(() => {
    const el = dialog.current;
    if (menu && el && !el.open) el.showModal();
    if (!menu && el?.open) el.close();
  }, [menu]);
  async function logout() {
    if (loggingOut) return;
    setLoggingOut(true);
    setLogoutError("");
    try {
      await signOut("/login");
    } catch {
      setLogoutError("Could not sign out. Please try again.");
      setLoggingOut(false);
    }
  }
  const profileName = user?.displayName || "Your account";
  const groups = (onPick?: () => void) => (
    <>
      <NavGroup title="Workspace" items={DESK} path={path} onPick={onPick} />
      <NavGroup
        title="Trading tools"
        items={TOOLS}
        path={path}
        onPick={onPick}
      />
      <NavGroup title="Account" items={ACCOUNT} path={path} onPick={onPick} />
    </>
  );
  const accountFooter = (
    <div className="space-y-3 border-t border-line pt-4">
      <ThemeButtons />
      {authEnabled && (
        <button
          type="button"
          onClick={() => void logout()}
          disabled={loggingOut}
          className="flex w-full items-center gap-3 rounded-xl p-3 text-sm font-medium text-muted hover:bg-field hover:text-fg"
        >
          <LogOut className="size-4" />
          {loggingOut ? "Signing out…" : "Log out"}
        </button>
      )}
      {logoutError && (
        <p role="alert" className="text-xs text-down">
          {logoutError}
        </p>
      )}
    </div>
  );

  return (
    <div
      className={`bg-bg text-fg ${chart ? "flex h-dvh flex-col overflow-hidden lg:flex-row" : "min-h-dvh lg:flex"}`}
    >
      <a
        href="#desk-content"
        className="sr-only focus:not-sr-only focus:fixed focus:z-50 focus:rounded-lg focus:bg-accent focus:px-4 focus:py-2 focus:text-bg"
      >
        Skip to content
      </a>
      <aside
        className={`hidden w-[248px] shrink-0 flex-col border-r border-line bg-surface px-4 py-6 lg:flex ${chart ? "h-full" : "sticky top-0 h-dvh"}`}
      >
        <Brand />
        <nav
          aria-label="Workspace"
          className="mt-8 flex-1 space-y-5 overflow-y-auto"
        >
          {groups()}
        </nav>
        {accountFooter}
      </aside>
      <div className={`flex min-w-0 flex-1 flex-col ${chart ? "min-h-0" : ""}`}>
        <header
          hidden={chart}
          className="desk-header flex h-[56px] shrink-0 items-center justify-between gap-3 border-b border-line bg-surface px-4 lg:px-8"
        >
          <div className="lg:hidden">
            <Brand />
          </div>
          <div className="hidden items-center gap-2 text-sm text-muted lg:flex">
            <span>Workspace</span>
            <span aria-hidden="true">/</span>
            <span className="font-medium text-fg">
              {[...DESK, ...TOOLS, ...ACCOUNT].find((item) => item.to === path)
                ?.label ?? "Elite Pro"}
            </span>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              aria-label={
                resolved === "dark"
                  ? "Switch to light theme"
                  : "Switch to dark theme"
              }
              onClick={() => setChoice(resolved === "dark" ? "light" : "dark")}
              className="grid size-10 place-items-center rounded-xl border border-line text-muted hover:text-fg"
            >
              {resolved === "dark" ? (
                <Sun className="size-4" />
              ) : (
                <Moon className="size-4" />
              )}
            </button>
            <Link
              to="/alerts"
              aria-label="Price alerts"
              className="hidden size-10 place-items-center rounded-xl border border-line text-muted hover:text-fg sm:grid"
            >
              <Bell className="size-4" />
            </Link>
            <Link
              to="/profile"
              aria-label="Open profile"
              className="flex items-center gap-2 rounded-xl border border-line px-2 py-1.5 hover:bg-field"
            >
              <span className="grid size-7 place-items-center rounded-full bg-accent-soft text-xs font-semibold text-accent">
                {user?.profileImageUrl?.startsWith(
                  "data:image/jpeg;base64,",
                ) ? (
                  <img
                    className="size-7 rounded-full"
                    src={user.profileImageUrl}
                    alt=""
                  />
                ) : (
                  profileName[0]?.toUpperCase()
                )}
              </span>
              <span className="hidden max-w-32 truncate text-sm font-medium sm:block">
                {profileName}
              </span>
            </Link>
          </div>
        </header>
        <div
          id="desk-content"
          className={
            chart
              ? "relative min-h-0 flex-1"
              : "mx-auto w-full max-w-[1440px] flex-1 pb-24 lg:pb-10"
          }
        >
          {offline && (
            <div
              role="status"
              className="fixed top-0 inset-x-0 z-[70] bg-ink p-2 text-center text-sm text-bg"
            >
              Offline · Prices may be out of date
            </div>
          )}
          {children}
        </div>
        <nav
          className={`z-30 shrink-0 border-t border-line bg-surface px-2 pb-[max(0.4rem,env(safe-area-inset-bottom))] pt-1 lg:hidden ${chart ? "relative" : "fixed inset-x-0 bottom-0"}`}
          aria-label="Primary"
          data-dock="elite"
        >
          <div className="mx-auto grid max-w-lg grid-cols-5 gap-1">
            {DOCK.map(({ to, label, icon: Icon, search }) => (
              <Link
                key={to}
                to={to}
                search={search}
                aria-current={path === to ? "page" : undefined}
                className={`flex min-h-12 min-w-0 flex-col items-center justify-center gap-1 rounded-lg px-0.5 text-[10px] font-medium ${path === to ? "bg-accent-soft text-accent" : "text-muted"}`}
              >
                <Icon className="size-5" />
                <span>{to === "/community" ? "Ideas" : label}</span>
              </Link>
            ))}
            <button
              type="button"
              onClick={() => setMenu(true)}
              aria-expanded={menu}
              className="flex min-h-12 flex-col items-center justify-center gap-1 rounded-lg text-[10px] font-medium text-muted"
            >
              <Menu className="size-5" />
              Menu
            </button>
          </div>
        </nav>
      </div>
      <dialog
        ref={dialog}
        onClose={() => setMenu(false)}
        onClick={(event) => {
          if (event.target === event.currentTarget) setMenu(false);
        }}
        className="fixed inset-0 m-0 h-dvh max-h-none w-full max-w-none bg-transparent p-0 text-fg backdrop:bg-black/50"
        aria-label="Navigation menu"
      >
        <div className="ml-auto flex h-full w-full max-w-sm flex-col bg-surface p-5 shadow-xl">
          <div className="flex items-center justify-between gap-2">
            <Brand />
            <button
              type="button"
              onClick={() => setMenu(false)}
              aria-label="Close menu"
              className="grid size-11 place-items-center rounded-xl bg-field"
            >
              <X className="size-5" />
            </button>
          </div>
          <nav
            aria-label="More navigation"
            className="mt-6 flex-1 space-y-5 overflow-y-auto"
          >
            {groups(() => setMenu(false))}
          </nav>
          {accountFooter}
        </div>
      </dialog>
    </div>
  );
}
