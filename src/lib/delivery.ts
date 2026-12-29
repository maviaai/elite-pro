import { createServerFn } from "@tanstack/react-start";
import { authMiddleware } from "./auth/middleware";
import { getSql } from "./db";
export function configured() {
  return Boolean(
    process.env.ALERT_SCHEDULER_ENABLED === "true" &&
    process.env.CRON_SECRET?.trim() &&
    process.env.RESEND_API_KEY?.trim() &&
    process.env.EMAIL_FROM?.trim(),
  );
}
export const deliveryAvailable = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .handler(async ({ context }) => {
    if (!configured()) return false;
    const sql = await getSql();
    return (
      (
        await sql`select id from "user" where id=${context.userId} and "emailVerified"`
      ).length > 0
    );
  });
