import { createFileRoute, Link } from "@tanstack/react-router";

export const Route = createFileRoute("/forgot")({ component: ForgotPage });

function ForgotPage() {
  return (
    <main className="flex min-h-screen flex-col items-center bg-bg px-6 pt-16">
      <p className="text-5xl font-bold tracking-tight">EP.</p>
      <h1 className="mt-3 text-2xl font-semibold">Reset password</h1>
      <p className="mt-8 max-w-sm text-sm leading-6 text-muted">
        This deployment does not send email, so a reset link cannot be delivered. Log in, then change the password under Settings. Passwords stay hashed on the server.
      </p>
      <Link to="/login" className="mt-8 flex h-12 w-full max-w-sm items-center justify-center rounded-2xl bg-ink text-sm font-medium text-bg">
        Back to log in
      </Link>
    </main>
  );
}
