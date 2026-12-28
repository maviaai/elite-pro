import { createFileRoute, Link, Navigate } from "@tanstack/react-router";
import { useState, type FormEvent } from "react";
import { authEnabled, signIn } from "@/lib/auth/client";
import { useCurrentUserState } from "@/lib/auth/use-current-user";
import { emailSession } from "@/lib/email-session";
import { resolveIdentifier } from "@/lib/account";
import { fieldClass } from "@/components/bits";

export const Route = createFileRoute("/login")({ component: LoginPage });

function LoginPage() {
  const { user, isPending } = useCurrentUserState();
  const [identifier, setIdentifier] = useState("");
  const [password, setPassword] = useState("");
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
      const resolved = await resolveIdentifier({ data: identifier });
      await emailSession("sign-in/email", { email: resolved.email, password, rememberMe: true });
      window.location.assign("/");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Sign-in failed");
      setPending(false);
    }
  }

  function startOauth(providerId: string, label: string) {
    setError(null);
    setOauth(label);
    void signIn(providerId, { callbackURL: "/", errorCallbackURL: "/login" }).catch((err: unknown) => {
      setOauth(null);
      setError(err instanceof Error ? err.message : `${label} sign-in did not start`);
    });
  }

  return (
    <main className="flex min-h-screen flex-col items-center bg-bg px-6 pt-16 pb-10">
      <p className="text-5xl font-bold tracking-tight">EP.</p>
      <h1 className="mt-3 text-2xl font-semibold">Welcome to Elite Pro</h1>
      {!authEnabled && <p className="mt-6 text-sm text-muted">Sign-in is disabled.</p>}
      {authEnabled && (
        <div className="mt-10 w-full max-w-sm">
          <form onSubmit={onSubmit} className="space-y-3">
            <input className={fieldClass} placeholder="Email or username" autoComplete="username" autoCapitalize="none" required value={identifier} onChange={(e) => setIdentifier(e.target.value)} />
            <div className="relative">
              <input className={`${fieldClass} pr-16`} type={show ? "text" : "password"} placeholder="Password" autoComplete="current-password" required value={password} onChange={(e) => setPassword(e.target.value)} />
              <button type="button" className="absolute top-1/2 right-4 -translate-y-1/2 text-xs text-muted" onClick={() => setShow((v) => !v)}>
                {show ? "Hide" : "Show"}
              </button>
            </div>
            {error && <p className="text-sm text-down" role="alert">{error}</p>}
            <button type="submit" disabled={pending} className="h-12 w-full rounded-2xl bg-ink text-sm font-medium text-bg disabled:opacity-60">
              {pending ? "Signing in…" : "Log in"}
            </button>
          </form>
          <Link to="/register" className="mt-3 flex h-12 w-full items-center justify-center rounded-2xl bg-accent text-sm font-medium text-bg">
            Create account
          </Link>
          <div className="mt-3 space-y-3">
            <button type="button" className="h-12 w-full rounded-2xl bg-field text-sm font-medium" onClick={() => startOauth("grok-google", "Google")}>
              {oauth === "Google" ? "Opening Google…" : "Continue with Google"}
            </button>
            <button type="button" className="h-12 w-full rounded-2xl bg-field text-sm font-medium" onClick={() => startOauth("grok-x", "X")}>
              {oauth === "X" ? "Opening X…" : "Continue with X"}
            </button>
          </div>
          {oauth && <p className="mt-3 text-center text-sm text-muted">If nothing opens, allow pop-ups for this site.</p>}
          <p className="mt-6 text-center text-sm text-muted">
            <Link to="/forgot" className="underline">Forgot password?</Link>
          </p>
        </div>
      )}
    </main>
  );
}
