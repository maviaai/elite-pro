import { useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import {
  confirmPasswordReset,
  requestPasswordReset,
} from "@/lib/auth/password-reset";
import { fieldClass } from "@/components/bits";

export const Route = createFileRoute("/forgot")({ component: ForgotPage });

function ForgotPage() {
  const [email, setEmail] = useState("");
  const [code, setCode] = useState("");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [step, setStep] = useState<"ask" | "code" | "done">("ask");
  const [devCode, setDevCode] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function send() {
    setBusy(true);
    setError(null);
    setDevCode(null);
    try {
      const result = await requestPasswordReset({ data: { email } });
      setDevCode(result.devCode);
      setStep("code");
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Could not send a reset code",
      );
    } finally {
      setBusy(false);
    }
  }

  async function apply() {
    setError(null);
    if (password !== confirm) {
      setError("The two passwords do not match");
      return;
    }
    setBusy(true);
    try {
      await confirmPasswordReset({ data: { email, code, password } });
      setStep("done");
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Could not reset the password",
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="auth-page">
      <div className="auth-brand">
        <span>EP.</span> ELITE PRO
      </div>
      <h1 className="mt-7 text-3xl font-semibold tracking-tight">
        Reset password
      </h1>
      {step === "ask" && (
        <form
          className="auth-card space-y-3"
          onSubmit={(event) => {
            event.preventDefault();
            void send();
          }}
        >
          <p className="text-sm leading-6 text-muted">
            Enter the email on the account. A reset code expires after 15
            minutes.
          </p>
          <input
            className={fieldClass}
            type="email"
            autoComplete="email"
            required
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            aria-label="Email"
            placeholder="Email"
          />
          <button
            type="submit"
            disabled={busy}
            className="h-12 w-full rounded-2xl bg-ink text-sm font-medium text-bg disabled:opacity-60"
          >
            {busy ? "Sending…" : "Send reset code"}
          </button>
        </form>
      )}
      {step === "code" && (
        <form
          className="auth-card space-y-3"
          onSubmit={(event) => {
            event.preventDefault();
            void apply();
          }}
        >
          <p className="text-sm leading-6 text-muted">
            {devCode
              ? "No mail server is configured in this development environment. The code is shown here so you can test. It is never shown in production."
              : `If an account is eligible, a code has been sent to ${email}. It expires in 15 minutes.`}
          </p>
          {devCode && (
            <p className="rounded-2xl bg-field px-4 py-3 text-center font-mono text-lg tracking-[0.3em]">
              {devCode}
            </p>
          )}
          <input
            className={fieldClass}
            inputMode="numeric"
            autoComplete="one-time-code"
            required
            value={code}
            onChange={(event) => setCode(event.target.value)}
            aria-label="8-digit code"
            placeholder="8-digit code"
          />
          <input
            className={fieldClass}
            type="password"
            autoComplete="new-password"
            required
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            aria-label="New password"
            placeholder="New password"
          />
          <input
            className={fieldClass}
            type="password"
            autoComplete="new-password"
            required
            value={confirm}
            onChange={(event) => setConfirm(event.target.value)}
            aria-label="Confirm new password"
            placeholder="Confirm new password"
          />
          <button
            type="submit"
            disabled={busy}
            className="h-12 w-full rounded-2xl bg-ink text-sm font-medium text-bg disabled:opacity-60"
          >
            {busy ? "Updating…" : "Update password"}
          </button>
          <button
            type="button"
            disabled={busy}
            className="h-11 w-full text-sm text-muted"
            onClick={() => void send()}
          >
            Send a new code
          </button>
        </form>
      )}
      {step === "done" && (
        <div className="auth-card">
          <p className="text-sm leading-6 text-muted">
            The password is updated. Sign in with the new one. The previous
            password no longer works.
          </p>
          <Link
            to="/login"
            className="mt-6 flex h-12 w-full items-center justify-center rounded-2xl bg-ink text-sm font-medium text-bg"
          >
            Log in
          </Link>
        </div>
      )}
      {error && <p className="mt-4 max-w-sm text-sm text-down">{error}</p>}
      {step !== "done" && (
        <Link to="/login" className="mt-6 text-sm text-muted underline">
          Back to log in
        </Link>
      )}
    </main>
  );
}
