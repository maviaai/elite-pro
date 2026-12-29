import { Plans } from "@/components/plans";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import {
  ChevronRight,
  Inbox,
  Settings,
  Bell,
  BookOpen,
  Calculator,
  HelpCircle,
  LogOut,
} from "lucide-react";
import { signOut } from "@/lib/auth/client";
import { useCurrentUser } from "@/lib/auth/use-current-user";
import { getDeskProfile, saveDeskPrefs } from "@/lib/account";
import { PageTitle, fieldClass } from "@/components/bits";
import { useTheme, type ThemeChoice } from "@/lib/theme";

export const Route = createFileRoute("/_app/profile")({
  component: ProfilePage,
});

const LINKS = [
  { to: "/inbox", label: "Notifications" },
  { to: "/settings", label: "Settings and security" },
  { to: "/alerts", label: "Price alerts" },
  { to: "/journal", label: "Trade journal" },
  { to: "/risk", label: "Risk calculator" },
  { to: "/help", label: "Help center" },
] as const;

function ProfilePage() {
  const user = useCurrentUser();
  const { choice, setChoice } = useTheme();
  const [username, setUsername] = useState("");
  const [timezone, setTimezone] = useState("UTC");
  const [language, setLanguage] = useState("en");
  const [createdAt, setCreatedAt] = useState<string | null>(null);
  const [verified, setVerified] = useState(false);
  const [providers, setProviders] = useState<string[]>([]);
  const [note, setNote] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    getDeskProfile()
      .then((profile) => {
        setUsername(profile.username ?? "");
        setTimezone(profile.timezone || "UTC");
        setLanguage(profile.language || "en");
        setCreatedAt(profile.createdAt);
        setVerified(profile.emailVerified);
        setProviders(profile.providers);
      })
      .catch(() =>
        setError("Could not load account preferences. Please try again."),
      );
  }, []);

  const handle = (username || user?.displayName || "Trader").replace(
    /\s+/g,
    "",
  );
  const initial = handle.slice(0, 1).toUpperCase();
  const joined = createdAt ? new Date(createdAt).toLocaleDateString() : "—";

  async function save() {
    setError(null);
    setNote(null);
    try {
      await saveDeskPrefs({ data: { timezone, language, theme: choice } });
      setNote("Saved");
    } catch {
      setError("Could not save");
    }
  }

  function pickTheme(next: ThemeChoice) {
    setChoice(next);
  }

  return (
    <main className="rise mx-auto max-w-3xl px-4 pt-5">
      <PageTitle>Profile</PageTitle>
      <div className="mt-4 flex items-center gap-3 rounded-3xl border border-line bg-surface p-4">
        <span className="grid h-14 w-14 place-items-center rounded-full bg-accent-soft text-base font-semibold text-accent">
          {user?.profileImageUrl?.startsWith("data:image/jpeg;base64,") ? (
            <img
              className="size-14 rounded-full"
              src={user.profileImageUrl}
              alt="Profile"
            />
          ) : (
            initial
          )}
        </span>
        <span className="min-w-0 flex-1">
          <span className="block font-semibold tracking-wide">
            {user?.displayName || handle}
          </span>
          <span className="block truncate text-sm text-muted">
            {user?.primaryEmail}
          </span>
        </span>
        <Link to="/settings" aria-label="Edit profile" className="text-muted">
          <ChevronRight className="h-4 w-4" />
        </Link>
      </div>
      <Plans />
      <div className="overflow-hidden rounded-3xl border border-line bg-surface px-4">
        {LINKS.map((item, i) => {
          const Icon = [
            Inbox,
            Settings,
            Bell,
            BookOpen,
            Calculator,
            HelpCircle,
          ][i];
          return (
            <Link
              key={item.to}
              to={item.to}
              className="flex h-12 items-center justify-between border-b border-line text-sm"
            >
              <span className="flex items-center gap-3">
                <Icon className="size-4 text-accent" />
                {item.label}
              </span>
              <ChevronRight className="h-4 w-4 text-muted" />
            </Link>
          );
        })}
        <button
          type="button"
          className="flex h-12 w-full items-center gap-3 text-sm text-down"
          onClick={() => {
            void signOut("/login");
          }}
        >
          <LogOut className="size-4" />
          Log out
        </button>
      </div>
      <details className="mt-5 rounded-2xl border border-line bg-surface p-4">
        <summary className="cursor-pointer font-semibold">
          Account details and preferences
        </summary>
        <dl className="mt-5 grid grid-cols-2 gap-2 text-sm">
          <div className="rounded-2xl bg-field px-4 py-3">
            <dt className="text-muted">Username</dt>
            <dd className="mt-1 font-medium">{username || "Not set"}</dd>
          </div>
          <div className="rounded-2xl bg-field px-4 py-3">
            <dt className="text-muted">Joined</dt>
            <dd className="mt-1 font-medium">{joined}</dd>
          </div>
          <div className="rounded-2xl bg-field px-4 py-3">
            <dt className="text-muted">Email</dt>
            <dd className="mt-1 font-medium">
              {verified ? "Verified" : "Unverified"}
            </dd>
          </div>
          <div className="rounded-2xl bg-field px-4 py-3">
            <dt className="text-muted">Google</dt>
            <dd className="mt-1 font-medium">
              {providers.includes("google") || providers.includes("grok-google")
                ? "Connected"
                : "Not connected"}
            </dd>
          </div>
        </dl>

        <h2 className="mt-8 text-lg font-semibold">Appearance</h2>
        <div className="mt-3 grid grid-cols-3 gap-2">
          {(["light", "dark", "system"] as ThemeChoice[]).map((item) => (
            <button
              key={item}
              type="button"
              onClick={() => pickTheme(item)}
              className={`h-11 rounded-2xl text-sm capitalize ${choice === item ? "bg-accent text-[#1a1814]" : "bg-field"}`}
            >
              {item}
            </button>
          ))}
        </div>

        <h2 className="mt-8 text-lg font-semibold">Preferences</h2>
        <div className="mt-3 space-y-2">
          <label className="block text-sm text-muted">
            Timezone
            <input
              className={`${fieldClass} mt-1`}
              value={timezone}
              onChange={(event) => setTimezone(event.target.value)}
              placeholder="UTC"
            />
          </label>
          <label className="block text-sm text-muted">
            Language
            <select
              className={`${fieldClass} mt-1`}
              value={language}
              onChange={(event) => setLanguage(event.target.value)}
            >
              <option value="en">English</option>
              <option value="ur">Urdu</option>
              <option value="ar">Arabic</option>
            </select>
          </label>
          <button
            type="button"
            className="h-12 w-full rounded-2xl bg-ink text-sm font-medium text-bg"
            onClick={() => void save()}
          >
            Save preferences
          </button>
          {error && <p className="text-sm text-down">{error}</p>}
          {note && <p className="text-sm text-up">{note}</p>}
        </div>
      </details>
    </main>
  );
}
