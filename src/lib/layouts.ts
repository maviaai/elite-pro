import { createServerFn } from "@tanstack/react-start";
import { authMiddleware } from "./auth/middleware";
import { getSql } from "./db";
import { findInst } from "./universe";

export const readLayouts = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .handler(async ({ context }) => {
    const sql = await getSql();
    const rows = await sql<{
      layouts: string;
    }>`select layouts::text as layouts from profiles where user_id=${context.userId}`;
    return rows[0]?.layouts ?? "{}";
  });
export const saveLayout = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .validator((v: { owner: string; key: string; value: string }) => {
    if (
      typeof v.value !== "string" ||
      v.value.length > 200000 ||
      !(v.key === "prefs" || findInst(v.key)?.symbol === v.key)
    )
      throw Error("Invalid layout");
    return v;
  })
  .handler(async ({ data, context }) => {
    if (context.userId !== data.owner) throw Error("Account changed");
    const sql = await getSql();
    await sql`insert into profiles(user_id,layouts) values(${context.userId},jsonb_build_object(${data.key}::text,${data.value}::jsonb))
 on conflict(user_id) do update set layouts=profiles.layouts || excluded.layouts`;
  });
