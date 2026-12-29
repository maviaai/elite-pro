import { createFileRoute, useRouter } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { authClient } from "@/lib/auth/client";
import { useCurrentUser } from "@/lib/auth/use-current-user";
import { saveIdentity, getDeskProfile } from "@/lib/account";
import { Security } from "@/components/security";
import { PageTitle, fieldClass } from "@/components/bits";

export const Route = createFileRoute("/_app/settings")({
  component: SettingsPage,
});

function SettingsPage() {
  const user = useCurrentUser();
  const { refetch } = authClient.useSession();
  const router = useRouter();
  const [name, setName] = useState(user?.displayName ?? "");
  const [username, setUsername] = useState("");
  const [avatar, picture] = useState<string>();
  const photo = avatar ?? user?.profileImageUrl;
  const [ready, setReady] = useState(false);
  const [busy, setBusy] = useState(false);
  const [current, setCurrent] = useState("");
  const [next, setNext] = useState("");
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setName(user?.displayName ?? "");
    getDeskProfile()
      .then((profile) => {
        setUsername(profile.username ?? "");
        setReady(true);
      })
      .catch(() => setError("Could not load profile. Reload before editing."));
  }, [user?.displayName]);
  async function prepare(file: File) {
    if (
      !["image/png", "image/jpeg", "image/webp"].includes(file.type) ||
      file.size > 5000000
    ) {
      setError("Choose a JPG, PNG or WebP under 5 MB.");
      return;
    }
    const bitmap = await createImageBitmap(file);
    try {
      const edge = Math.min(bitmap.width, bitmap.height);
      const canvas = document.createElement("canvas");
      canvas.width = canvas.height = 160;
      canvas
        .getContext("2d")!
        .drawImage(
          bitmap,
          (bitmap.width - edge) / 2,
          (bitmap.height - edge) / 2,
          edge,
          edge,
          0,
          0,
          160,
          160,
        );
      picture(canvas.toDataURL("image/jpeg", 0.82));
      setError(null);
      setMessage("Photo ready. Save your profile to apply it.");
    } finally {
      bitmap.close();
    }
  }

  async function run(action: () => Promise<void>) {
    if (busy) return;
    setBusy(true);
    setMessage(null);
    setError(null);
    try {
      await action();
    } catch {
      setError("Could not save. Check your details and try again.");
    } finally {
      setBusy(false);
    }
  }
  async function saveProfile() {
    if (name.trim().length < 2 || name.trim().length > 60) {
      setError("Enter a name between 2 and 60 characters.");
      return;
    }
    if (username && !/^[a-zA-Z0-9_]{1,20}$/.test(username)) {
      setError("Use up to 20 letters, numbers or underscores.");
      return;
    }
    setError(null);
    setMessage(null);
    if (!user || !ready) return;
    await saveIdentity({ data: { owner: user.id, name, username, avatar } });
    await refetch();
    picture(undefined);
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
      setError("Check your current password and try again.");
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
        <div className="flex items-center gap-3">
          {photo?.startsWith("data:image/jpeg;base64,") && (
            <img
              src={photo}
              width={56}
              height={56}
              alt="Profile"
              className="rounded-full"
            />
          )}
          <label className="cursor-pointer py-4 text-accent">
            Choose photo
            <input
              className="sr-only"
              type="file"
              accept="image/jpeg,image/png,image/webp"
              disabled={busy || !ready}
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) void run(() => prepare(f));
                e.target.value = "";
              }}
            />
          </label>
          {photo && (
            <button disabled={busy} onClick={() => picture("")}>
              Remove
            </button>
          )}
        </div>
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
          disabled={busy || !ready}
          className="h-12 w-full rounded-2xl bg-ink text-sm font-medium text-bg"
          onClick={() => void run(saveProfile)}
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
          disabled={busy}
          className="h-12 w-full rounded-2xl bg-field text-sm font-medium"
          onClick={() => void run(savePassword)}
        >
          Update password
        </button>
      </div>
      {error && <p className="mt-4 text-sm text-down">{error}</p>}
      {message && <p className="mt-4 text-sm text-up">{message}</p>}
      <Security />
    </main>
  );
}
