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
