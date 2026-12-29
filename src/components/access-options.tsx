import { useEffect, useState } from "react";
import { authClient } from "@/lib/auth/client";
import { createServerFn } from "@tanstack/react-start";

export const getOptions = createServerFn({ method: "GET" }).handler(
  async () => ({
    verification: Boolean(
      process.env.RESEND_API_KEY?.trim() && process.env.EMAIL_FROM?.trim(),
    ),
    twitter: Boolean(
      process.env.TWITTER_CLIENT_ID?.trim() &&
      process.env.TWITTER_CLIENT_SECRET?.trim(),
    ),
    google: Boolean(
      process.env.GOOGLE_CLIENT_ID?.trim() &&
      process.env.GOOGLE_CLIENT_SECRET?.trim(),
    ),
    temporary:
      process.env.VERCEL_ENV === "preview" && !process.env.DATABASE_URL?.trim(),
    mail:
      Boolean(
        process.env.RESEND_API_KEY?.trim() && process.env.EMAIL_FROM?.trim(),
      ) ||
      (!process.env.VERCEL &&
        process.env.NODE_ENV === "development" &&
        !process.env.DATABASE_URL &&
        !process.env.POSTGRES_URL),
  }),
);

export function AccessOptions({ reset = false }: { reset?: boolean }) {
  const [options, setOptions] =
    useState<Awaited<ReturnType<typeof getOptions>>>();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState(false);
  useEffect(() => {
    void getOptions()
      .then(setOptions)
      .catch(() => setError(true));
  }, []);
  async function social(provider: "google" | "twitter") {
    setPending(true);
    setError(false);
    try {
      const result = await authClient.signIn.social({
        provider,
        callbackURL: "/",
        errorCallbackURL: "/login?error=provider",
      });
      if (result.error) throw new Error();
    } catch {
      setPending(false);
      setError(true);
    }
  }
  return (
    <>
      {options?.temporary && (
        <p className="mx-auto mt-3 max-w-sm rounded-xl bg-accent-soft p-3 text-xs leading-5 text-accent">
          Preview accounts are temporary.{" "}
          <a
            className="underline"
            href="https://elite-pro-azure.vercel.app/login"
          >
            Use the live app for a saved account.
          </a>
        </p>
      )}
      {reset && options && !options.mail && (
        <p role="status" className="mt-4 text-sm text-down">
          Password recovery email is currently unavailable.
        </p>
      )}
      {!reset && options?.google && (
        <button
          className="mt-3 h-12 w-full rounded-2xl border border-line bg-field font-semibold"
          type="button"
          disabled={pending}
          onClick={() => social("google")}
        >
          {pending ? "Opening…" : "Continue with Google"}
        </button>
      )}
      {!reset && options?.twitter && (
        <button
          type="button"
          disabled={pending}
          className="mt-3 h-12 w-full rounded-2xl bg-ink text-bg"
          onClick={() => social("twitter")}
        >
          Continue with X
        </button>
      )}
      {error && (
        <p role="alert" className="mt-3 text-sm text-down">
          Sign-in options could not load. Please try again.
        </p>
      )}
    </>
  );
}
