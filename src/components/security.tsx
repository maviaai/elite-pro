import { useState, useEffect } from "react";
import { authClient } from "@/lib/auth/client";
import { getOptions } from "./access-options";
import { fieldClass } from "./bits";

export function Security() {
  const { data, refetch } = authClient.useSession();
  const [available, setAvailable] = useState(false),
    [password, setPassword] = useState(""),
    [code, setCode] = useState(""),
    [notice, setNotice] = useState(""),
    [busy, setBusy] = useState(false),
    [confirm, setConfirm] = useState(""),
    [setup, setSetup] = useState<{ key: string; codes: string[] } | null>(null);
  useEffect(() => {
    void getOptions()
      .then((v) => setAvailable(v.verification))
      .catch(() => setAvailable(false));
  }, []);
  const u = data?.user;
  if (!u) return null;
  async function run(action: () => Promise<void>) {
    setBusy(true);
    setNotice("");
    try {
      await action();
    } catch (e) {
      setNotice(e instanceof Error ? e.message : "Please try again.");
    } finally {
      setBusy(false);
    }
  }
  function check(r: { error: { message?: string } | null }) {
    if (r.error)
      throw Error(r.error.message || "Request failed. Please sign in again.");
  }
  return (
    <fieldset
      disabled={busy}
      className="my-6 space-y-4 rounded-3xl border border-line bg-surface p-5"
    >
      <h2 className="text-xl font-semibold">Account security</h2>
      <p className="text-sm text-muted">
        {u.emailVerified
          ? "Email verified"
          : available
            ? "Email unverified"
            : "Verification email is unavailable until the sender is configured."}
      </p>
      {!u.emailVerified && available && (
        <button
          className="primary-action"
          onClick={() =>
            run(async () => {
              check(
                await authClient.sendVerificationEmail({
                  email: u.email,
                  callbackURL: "/settings",
                }),
              );
              setNotice("Check your inbox for the verification link.");
            })
          }
        >
          Send verification link
        </button>
      )}
      <h3 className="font-semibold">
        Authenticator · {u.twoFactorEnabled ? "On" : "Off"}
      </h3>
      <p className="text-sm text-muted">
        Protect email and password login with a six-digit code. Social sign-ins
        use the provider’s security settings.
      </p>
      {!setup ? (
        <>
          <input
            className={fieldClass}
            type="password"
            placeholder="Password for security changes"
            autoComplete="current-password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />
          <button
            className="primary-action"
            disabled={!password}
            onClick={() =>
              run(async () => {
                if (u.twoFactorEnabled) {
                  check(await authClient.twoFactor.disable({ password }));
                  await refetch();
                  setNotice("Authenticator disabled.");
                } else {
                  const r = await authClient.twoFactor.enable({ password });
                  check(r);
                  if (r.data)
                    setSetup({
                      key: new URL(r.data.totpURI).searchParams.get("secret")!,
                      codes: r.data.backupCodes,
                    });
                }
                setPassword("");
              })
            }
          >
            {u.twoFactorEnabled
              ? "Disable authenticator"
              : "Set up authenticator"}
          </button>
        </>
      ) : (
        <>
          <p>Enter this setup key in your authenticator app.</p>
          <code className="block break-all">{setup.key}</code>
          <p>Save these one-use backup codes privately before continuing.</p>
          <pre className="whitespace-pre-wrap text-sm">
            {setup.codes.join("  ")}
          </pre>
          <input
            className={fieldClass}
            placeholder="Six-digit code"
            inputMode="numeric"
            value={code}
            onChange={(e) => setCode(e.target.value)}
          />
          <button
            className="primary-action"
            onClick={() =>
              run(async () => {
                check(await authClient.twoFactor.verifyTotp({ code }));
                setSetup(null);
                setCode("");
                await refetch();
                setNotice("Authenticator enabled.");
              })
            }
          >
            Confirm authenticator
          </button>
        </>
      )}
      <button
        className="w-full rounded-xl bg-field p-3 text-sm"
        onClick={() =>
          run(async () => {
            check(await authClient.revokeOtherSessions());
            setNotice("Other sessions signed out.");
          })
        }
      >
        Sign out other devices
      </button>
      <details className="border-t border-line pt-4">
        <summary className="cursor-pointer text-down">Delete account</summary>
        <p className="my-3 text-sm">
          Permanently erase your account, watchlists, posts, alerts and journal.
          Enter your password above or sign in again within five minutes. Type
          DELETE to confirm.
        </p>
        <input
          placeholder="DELETE"
          className={fieldClass}
          value={confirm}
          onChange={(e) => setConfirm(e.target.value)}
        />
        <button
          disabled={confirm !== "DELETE"}
          className="mt-3 rounded-xl bg-down px-4 py-3 text-bg"
          onClick={() =>
            run(async () => {
              check(
                await authClient.deleteUser({
                  password: password || undefined,
                }),
              );
              window.location.replace("/login");
            })
          }
        >
          Permanently delete account
        </button>
      </details>
      <p role="status" className="text-sm">
        {busy ? "Working…" : notice}
      </p>
    </fieldset>
  );
}
