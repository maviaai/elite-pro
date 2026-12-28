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
      const handle = email.split("@")[0] ?? "";
      try {
        await claimUsername({ data: handle });
      } catch {
        await claimUsername({ data: "" }).catch(() => undefined);
      }
      window.location.assign("/");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not create the account");
      setPending(false);
    }
  }

  return (
    <main className="flex min-h-screen flex-col items-center bg-bg px-6 pt-16 pb-10">
      <p className="text-5xl font-bold tracking-tight">EP.</p>
      <h1 className="mt-3 text-2xl font-semibold">Create account</h1>
      <form onSubmit={onSubmit} className="mt-10 w-full max-w-sm space-y-3">
        <input className={fieldClass} placeholder="Full name" autoComplete="name" required value={name} onChange={(e) => setName(e.target.value)} />
        <input className={fieldClass} type="email" placeholder="Email" autoComplete="email" autoCapitalize="none" required value={email} onChange={(e) => setEmail(e.target.value)} />
        <div className="relative">
          <input className={`${fieldClass} pr-16`} type={show ? "text" : "password"} placeholder="Password" autoComplete="new-password" required value={password} onChange={(e) => setPassword(e.target.value)} />
          <button type="button" className="absolute top-1/2 right-4 -translate-y-1/2 text-xs text-muted" onClick={() => setShow((v) => !v)}>
            {show ? "Hide" : "Show"}
          </button>
        </div>
        <input className={fieldClass} type={show ? "text" : "password"} placeholder="Confirm password" autoComplete="new-password" required value={confirm} onChange={(e) => setConfirm(e.target.value)} />
        {error && <p className="text-sm text-down" role="alert">{error}</p>}
        <button type="submit" disabled={pending} className="h-12 w-full rounded-2xl bg-accent text-sm font-medium text-bg disabled:opacity-60">
          {pending ? "Creating…" : "Create account"}
        </button>
      </form>
      <p className="mt-6 text-sm text-muted">
        Already have an account? <Link to="/login" className="font-medium text-accent">Log in</Link>
      </p>
    </main>
  );
}
