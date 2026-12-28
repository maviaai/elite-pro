import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { ChevronRight } from "lucide-react";
import { signOut } from "@/lib/auth/client";
import { useCurrentUser } from "@/lib/auth/use-current-user";
import { getDeskProfile } from "@/lib/account";
import { PageTitle } from "@/components/bits";

export const Route = createFileRoute("/_app/profile")({ component: ProfilePage });

const LINKS = [
  { to: "/inbox", label: "Inbox" },
  { to: "/settings", label: "Settings" },
  { to: "/alerts", label: "Price alerts" },
  { to: "/journal", label: "Trade journal" },
  { to: "/risk", label: "Risk calculator" },
  { to: "/help", label: "Help center" },
] as const;

function ProfilePage() {
  const user = useCurrentUser();
  const [username, setUsername] = useState<string | null>(null);
  useEffect(() => {
    getDeskProfile().then((profile) => setUsername(profile.username)).catch(() => setUsername(null));
  }, []);
  const handle = (username || user?.displayName || "Trader").replace(/\s+/g, "");
  const initial = handle.slice(0, 1).toUpperCase();

  return (
    <main className="rise px-5 pt-8">
      <PageTitle>Profile</PageTitle>
      <div className="mt-6 flex items-center gap-3">
        <span className="grid h-12 w-12 place-items-center rounded-full bg-field text-sm font-semibold">{initial}</span>
        <span className="min-w-0 flex-1">
          <span className="block font-semibold tracking-wide">{handle.toUpperCase()}</span>
          <span className="block text-sm text-muted">0 followers</span>
        </span>
        <ChevronRight className="h-4 w-4 text-muted" />
      </div>
      <div className="mt-5 rounded-2xl bg-accent-soft px-4 py-4">
        <p className="font-semibold">Basic</p>
        <p className="text-sm text-muted">Your plan</p>
      </div>
      <div className="mt-2">
        {LINKS.map((item) => (
          <Link key={item.to} to={item.to} className="flex h-12 items-center border-b border-line text-sm">
            {item.label}
          </Link>
        ))}
        <button type="button" className="flex h-12 w-full items-center text-sm" onClick={() => { void signOut("/login"); }}>
          Log out
        </button>
      </div>
    </main>
  );
}
