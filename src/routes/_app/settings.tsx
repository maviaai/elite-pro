import { createFileRoute, useRouter } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { authClient } from "@/lib/auth/client";
import { useCurrentUser } from "@/lib/auth/use-current-user";
import { claimUsername, getDeskProfile } from "@/lib/account";
import { Security } from "@/components/security";
import { PageTitle, fieldClass } from "@/components/bits";

export const Route = createFileRoute("/_app/settings")({
  component: SettingsPage,
});

function SettingsPage() {
  const user = useCurrentUser();
  const router = useRouter();
  const [name, setName] = useState(user?.displayName ?? "");
  const [username, setUsername] = useState("");
  const [current, setCurrent] = useState("");
  const [next, setNext] = useState("");
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setName(user?.displayName ?? "");
    getDeskProfile()
      .then((profile) => setUsername(profile.username ?? ""))
      .catch(() => undefined);
  }, [user?.displayName]);

  async function saveProfile() {
    setError(null);
    setMessage(null);
    const updated = await authClient.updateUser({ name: name.trim() });
    if (updated.error) {
      setError(updated.error.message || "Could not update your name");
      return;
    }
    await claimUsername({ data: username });
    await authClient.getSession();
    await router.invalidate();
    setMessage("Saved");
  }

  async function savePassword() {
    setError(null);
    setMessage(null);
    if (next.length < 8) {
      setError("Use at least 8 characters");
      return;
    }
    const updated = await authClient.changePassword({
      currentPassword: current,
      newPassword: next,
      revokeOtherSessions: true,
    });
    if (updated.error) {
      setError(updated.error.message || "Could not change the password");
      return;
    }
    setCurrent("");
    setNext("");
    setMessage("Password updated");
  }

  return (
    <main className="rise mx-auto max-w-xl px-5 pt-8">
      <PageTitle>Settings</PageTitle>
      <div className="mt-5 space-y-2">
        <input
          className={fieldClass}
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="Name"
        />
        <input
          className={fieldClass}
          value={username}
          onChange={(e) => setUsername(e.target.value)}
          placeholder="Username"
          autoCapitalize="none"
        />
        <p className="text-sm text-muted">{user?.primaryEmail}</p>
        <button
          type="button"
          className="h-12 w-full rounded-2xl bg-ink text-sm font-medium text-bg"
          onClick={() =>
            void saveProfile().catch((err: unknown) =>
              setError(err instanceof Error ? err.message : "Could not save"),
            )
          }
        >
          Save profile
        </button>
      </div>
      <h2 className="mt-8 text-lg font-semibold">Password</h2>
      <div className="mt-3 space-y-2">
        <input
          className={fieldClass}
          type="password"
          value={current}
          onChange={(e) => setCurrent(e.target.value)}
          placeholder="Current password"
          autoComplete="current-password"
        />
        <input
          className={fieldClass}
          type="password"
          value={next}
          onChange={(e) => setNext(e.target.value)}
          placeholder="New password"
          autoComplete="new-password"
        />
        <button
          type="button"
          className="h-12 w-full rounded-2xl bg-field text-sm font-medium"
          onClick={() =>
            void savePassword().catch(() =>
              setError("Could not change the password. Please try again."),
            )
          }
        >
          Update password
        </button>
      </div>
      {error && <p className="mt-4 text-sm text-down">{error}</p>}
      {message && <p className="mt-4 text-sm text-up">{message}</p>}
      <Security/>
    </main>
  );
}
