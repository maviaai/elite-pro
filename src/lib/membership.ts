import { createServerFn } from "@tanstack/react-start";
import { authMiddleware } from "./auth/middleware";
import { getSql } from "./db";

async function isAdmin(id: string) {
  if (
    !id ||
    id === "dev-user" ||
    !process.env.DESK_ADMIN_IDS?.split(",")
      .map((v) => v.trim())
      .includes(id)
  )
    return false;
  const sql = await getSql();
  return (
    (
      await sql`select id from "user" where id=${id} and "emailVerified" and "twoFactorEnabled"`
    ).length === 1
  );
}
export const membership = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .handler(async ({ context }) => {
    const sql = await getSql();
    const [row] = await sql<{
      plan: string;
      body: string | null;
    }>`select coalesce((select membership from profiles where user_id=${context.userId}),'Free') as plan,(select body from desk_notice where id=1) as body`;
    return { ...row, admin: await isAdmin(context.userId) };
  });
export const manage = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .validator(
    (v: { id?: string; plan?: string; notice?: string; revoke?: boolean }) => v,
  )
  .handler(async ({ context, data }) => {
    if (!(await isAdmin(context.userId))) throw Error("Forbidden");
    const sql = await getSql();
    if (typeof data.notice === "string")
      await sql`insert into desk_notice values(1,${data.notice.trim().slice(0, 500)}) on conflict(id) do update set body=excluded.body`;
    if (data.id && data.plan && ["Free", "Premium", "Pro"].includes(data.plan))
      await sql`insert into profiles(user_id,membership) select id,${data.plan} from "user" where id=${data.id} on conflict(user_id) do update set membership=excluded.membership`;
    if (data.id && data.revoke === true && data.id !== context.userId)
      await sql`delete from "session" where "userId"=${data.id}`;
    return sql<{
      id: string;
      email: string;
      plan: string;
      issue: string | null;
    }>`select u.id,u.email,coalesce(p.membership,'Free') as plan,p.last_error||' · '||p.error_at::text as issue from "user" u left join profiles p on u.id=p.user_id order by u."createdAt" desc limit 100`;
  });
export const reportIssue = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .validator((v: string) => (/^\/[a-z]{0,22}$/.test(v) ? v : "other"))
  .handler(async ({ context, data }) => {
    const sql = await getSql();
    await sql`insert into profiles(user_id,last_error,error_at) values(${context.userId},${data},now()) on conflict(user_id) do update set last_error=excluded.last_error,error_at=now() where profiles.error_at is null or profiles.error_at<now()-interval '1 minute'`;
  });
