import { AccessOptions } from "@/components/access-options";
import { useState, useEffect } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import {
  confirmPasswordReset, verifyPasswordCode,
  requestPasswordReset,
} from "@/lib/auth/password-reset";
import { fieldClass } from "@/components/bits";

export const Route = createFileRoute("/forgot")({ component: ForgotPage });

function ForgotPage() {
  const [ready,setReady]=useState(false);
  useEffect(()=>setReady(true),[]);
  const [email, setEmail] = useState("");
  const [code, setCode] = useState("");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [step, setStep] = useState<"ask" | "code" | "password" | "done">("ask");
  const [devCode, setDevCode] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [ticket,setTicket] = useState("");
  const [busy, setBusy] = useState(false);

  async function send(address=email) {
    if(busy)return;setEmail(address);
    setBusy(true);
    setError(null);
    setDevCode(null);
    try {
      const result = await requestPasswordReset({ data: { email:address } });
      setDevCode(result.devCode);
      setTicket(""); setCode(""); setStep("code");
    } catch {
      setError(
        "Could not send a reset code. Check email availability or try again later.",
      );
    } finally {
      setBusy(false);
    }
  }

  async function apply() {
    if(busy)return;
    setError(null);
    if(step==="code"){
      setBusy(true);
      try {
        setTicket(await verifyPasswordCode({data:{email,code}}));
        setCode(""); setDevCode(null); setStep("password");
      } catch { setError("Invalid or expired code. Check the digits or request another code."); }
      finally {setBusy(false)}
      return;
    }
    if (password !== confirm) {
      setError("The two passwords do not match");
      return;
    }
    setBusy(true);
    try {
      await confirmPasswordReset({ data: { email, code:ticket, password } });
      setStep("done");
    } catch {
      setError(
        "Could not reset your password. Request a new code and try again.",
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="auth-page">
      <div className="auth-brand">
        <img src="/__grok/icon-192.png" width="38" height="38" alt=""/> Elite Pro Trading
      </div>
      <h1 className="mt-7 text-3xl font-semibold tracking-tight">
        Reset password
      </h1>
      <AccessOptions reset />
      {step === "ask" && (
        <form
          className="auth-card space-y-3"
          onSubmit={(event) => {
            event.preventDefault();
            void send(String(new FormData(event.currentTarget).get("email") ?? "").trim());
          }}
        >
          <p className="text-sm leading-6 text-muted">
            Enter the email on the account. A reset code expires after 15
            minutes.
          </p>
          <input
            className={fieldClass}
            type="email" name="email" disabled={!ready}
            autoComplete="email"
            required
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            aria-label="Email"
            placeholder="Email"
          />
          <button
            type="submit"
            disabled={busy || !ready}
            className="h-12 w-full rounded-2xl bg-ink text-sm font-medium text-bg disabled:opacity-60"
          >
            {busy ? "Sending…" : "Send reset code"}
          </button>
        </form>
      )}
      {(step === "code" || step === "password") && (
        <form
          className="auth-card space-y-3"
          onSubmit={(event) => {
            event.preventDefault();
            void apply();
          }}
        >
          {step==="code" ? <>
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
            onChange={(event) => setCode(event.target.value.replace(/\D/g,"").slice(0,8))}
            aria-label="8-digit code"
            placeholder="8-digit code" minLength={8} maxLength={8}
          />
          </> : <>
          <p className="text-sm text-up">Email confirmed. Choose a new password within five minutes.</p>
          <input
            className={fieldClass}
            type="password"
            autoComplete="new-password"
            required
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            aria-label="New password"
            placeholder="New password" minLength={8} maxLength={128}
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
          /></>}
          <button
            type="submit"
            disabled={busy}
            className="h-12 w-full rounded-2xl bg-ink text-sm font-medium text-bg disabled:opacity-60"
          >
            {busy ? "Please wait…" : step==="code" ? "Verify code" : "Update password"}
          </button>
          <button
            type="button"
            disabled={busy}
            className="h-11 w-full text-sm text-muted"
            onClick={() => void send()}
          >
            Send a new code
          </button>
          <button type="button" disabled={busy} className="w-full text-sm text-accent" onClick={()=>{setError(null);setStep("ask");setTicket("");setDevCode(null);setPassword("");setConfirm("")}}>Change email</button>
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
