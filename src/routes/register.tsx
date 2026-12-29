import { AccessOptions } from "@/components/access-options";
import { createFileRoute, Link, Navigate } from "@tanstack/react-router";
import { useState, type FormEvent } from "react";
import { useCurrentUserState } from "@/lib/auth/use-current-user";
import { emailSession } from "@/lib/email-session";
import { claimUsername } from "@/lib/account";
import { fieldClass } from "@/components/bits";

export const Route = createFileRoute("/register")({ component: RegisterPage });

function RegisterPage() {
  const { user, isPending } = useCurrentUserState();
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [show, setShow] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  if (isPending) return <main className="min-h-screen bg-bg" />;
  if (user) return <Navigate to="/" />;

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    if (name.trim().length < 2) {
      setError("Enter your name");
      return;
    }
    if (password.length < 8) {
      setError("Use at least 8 characters");
      return;
    }
    if (password !== confirm) {
      setError("Passwords do not match");
      return;
    }
    setError(null);
    setPending(true);
    try {
      await emailSession("sign-up/email", {
        name: name.trim(),
        email: email.trim().toLowerCase(),
        password,
      });
      // Do not expose a user's email prefix as a public-looking handle.
      await claimUsername({ data: "" }).catch(() => undefined);
      window.location.assign("/");
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Could not create the account",
      );
      setPending(false);
    }
  }

  return (
    <main className="auth-page">
      <div className="auth-brand">
        <span>EP.</span> ELITE PRO
      </div>
      <h1 className="mt-7 text-3xl font-semibold tracking-tight">
        Create your account
      </h1>
      <p className="mt-2 text-sm text-muted">
        Build your watchlist and track markets.
      </p>
      <form onSubmit={onSubmit} className="auth-card space-y-3">
        <input
          className={fieldClass}
          aria-label="Full name"
          placeholder="Full name"
          autoComplete="name"
          required
          value={name}
          onChange={(e) => setName(e.target.value)}
        />
        <input
          className={fieldClass}
          type="email"
          aria-label="Email"
          placeholder="Email"
          autoComplete="email"
          autoCapitalize="none"
          required
          value={email}
          onChange={(e) => setEmail(e.target.value)}
        />
        <div className="relative">
          <input
            className={`${fieldClass} pr-16`}
            type={show ? "text" : "password"}
            aria-label="Password"
            placeholder="Password"
            autoComplete="new-password"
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
        <input
          className={fieldClass}
          type={show ? "text" : "password"}
          aria-label="Confirm password"
          placeholder="Confirm password"
          autoComplete="new-password"
          required
          value={confirm}
          onChange={(e) => setConfirm(e.target.value)}
        />
        {error && (
          <p className="text-sm text-down" role="alert">
            {error}
          </p>
        )}
        <button
          type="submit"
          disabled={pending}
          className="h-12 w-full rounded-2xl bg-accent text-sm font-medium text-bg disabled:opacity-60"
        >
          {pending ? "Creating…" : "Create account"}
        </button>
        <AccessOptions />
      </form>
      <p className="mt-6 text-sm text-muted">
        Already have an account?{" "}
        <Link to="/login" className="font-medium text-accent">
          Log in
        </Link>
      </p>
      <a className="mt-5 block text-sm text-muted underline" href="/policies">Privacy, terms and risk</a>
    </main>
  );
}
