import { AccessOptions } from "@/components/access-options";
import { createFileRoute, Link, Navigate } from "@tanstack/react-router";
import { useState, type FormEvent } from "react";
import {
  authClient,
  authEnabled,
  socialAuthEnabled,
  signIn,
} from "@/lib/auth/client";
import { useCurrentUserState } from "@/lib/auth/use-current-user";
import { emailSession } from "@/lib/email-session";
import { fieldClass } from "@/components/bits";

export const Route = createFileRoute("/login")({ component: LoginPage });

function LoginPage() {
  const { user, isPending } = useCurrentUserState();
  const [identifier, setIdentifier] = useState("");
  const [password, setPassword] = useState("");
  const [challenge, setChallenge] = useState(false);
  const [show, setShow] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const [oauth, setOauth] = useState<string | null>(null);

  if (isPending) return <main className="min-h-screen bg-bg" />;
  if (user) return <Navigate to="/" />;

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    setError(null);
    setPending(true);
    try {
      const outcome = await emailSession("sign-in/email", {
        email: identifier.trim().toLowerCase(),
        password,
        rememberMe: true,
      });
      if (outcome === "challenge") {
        setChallenge(true);
        setPassword("");
        setPending(false);
        return;
      }
      window.location.assign("/");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Sign-in failed");
      setPending(false);
    }
  }

  if (challenge)
    return (
      <main className="auth-page">
        <h1 className="text-2xl font-semibold">Two-step login</h1>
        <form
          className="auth-card space-y-4"
          onSubmit={async (e) => {
            e.preventDefault();
            setPending(true);
            setError(null);
            try {
              const code = password.trim();
              const r = /^\d{6}$/.test(code)
                ? await authClient.twoFactor.verifyTotp({ code })
                : await authClient.twoFactor.verifyBackupCode({ code });
              if (r.error) throw Error();
              window.location.assign("/");
            } catch {
              setError("Invalid or expired code. Retry or sign in again.");
              setPending(false);
            }
          }}
        >
          <label>
            Authenticator or backup code
            <input
              required
              className={fieldClass}
              autoComplete="one-time-code"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
          </label>
          {error && <p role="alert">{error}</p>}
          <button className="primary-action" disabled={pending}>
            Verify and sign in
          </button>
          <button type="button" onClick={() => window.location.reload()}>
            Start again
          </button>
        </form>
      </main>
    );
  function startOauth(providerId: string, label: string) {
    setError(null);
    setOauth(label);
    void signIn(providerId, {
      callbackURL: "/",
      errorCallbackURL: "/login",
    }).catch((err: unknown) => {
      setOauth(null);
      setError(
        err instanceof Error ? err.message : `${label} sign-in did not start`,
      );
    });
  }

  return (
    <main className="auth-page">
      <div className="auth-brand">
        <span>EP.</span> ELITE PRO
      </div>
      <h1 className="mt-7 text-3xl font-semibold tracking-tight">
        Welcome back
      </h1>
      <p className="mt-2 text-sm text-muted">
        Sign in to your trading workspace.
      </p>
      {!authEnabled && (
        <p className="mt-6 text-sm text-muted">Sign-in is disabled.</p>
      )}
      {authEnabled && (
        <div className="auth-card">
          <form onSubmit={onSubmit} className="space-y-3">
            <input
              className={fieldClass}
              type="email"
              aria-label="Email"
              placeholder="Email"
              autoComplete="username"
              autoCapitalize="none"
              required
              value={identifier}
              onChange={(e) => setIdentifier(e.target.value)}
            />
            <div className="relative">
              <input
                className={`${fieldClass} pr-16`}
                type={show ? "text" : "password"}
                aria-label="Password"
                placeholder="Password"
                autoComplete="current-password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
              />
              <button
                type="button"
                className="absolute top-1/2 right-4 -translate-y-1/2 text-xs text-muted"
                onClick={() => setShow((v) => !v)}
              >
                {show ? "Hide" : "Show"}
              </button>
            </div>
            {error && (
              <p className="text-sm text-down" role="alert">
                {error}
              </p>
            )}
            <button
              type="submit"
              disabled={pending || Boolean(oauth)}
              className="h-12 w-full rounded-2xl bg-ink text-sm font-medium text-bg disabled:opacity-60"
            >
              {pending ? "Signing in…" : "Log in"}
            </button>
          </form>
          <Link
            to="/register"
            className="mt-3 flex h-12 w-full items-center justify-center rounded-2xl bg-accent text-sm font-medium text-bg"
          >
            Create account
          </Link>
          <AccessOptions />
          {socialAuthEnabled && (
            <div className="mt-3 space-y-3">
              <button
                type="button"
                className="h-12 w-full rounded-2xl bg-field text-sm font-medium"
                onClick={() => startOauth("grok-google", "Google")}
              >
                {oauth === "Google"
                  ? "Opening Google…"
                  : "Continue with Google"}
              </button>
              <button
                type="button"
                className="h-12 w-full rounded-2xl bg-field text-sm font-medium"
                onClick={() => startOauth("grok-x", "X")}
              >
                {oauth === "X" ? "Opening X…" : "Continue with X"}
              </button>
            </div>
          )}
          {oauth && (
            <p className="mt-3 text-center text-sm text-muted">
              If nothing opens, allow pop-ups for this site.
            </p>
          )}
          <p className="mt-6 text-center text-sm text-muted">
            <Link to="/forgot" className="underline">
              Forgot password?
            </Link>
          </p>
        </div>
      )}
      <a className="mt-5 block text-sm text-muted underline" href="/policies">Privacy, terms and risk</a>
    </main>
  );
}
