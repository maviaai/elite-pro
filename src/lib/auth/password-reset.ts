import { createServerFn } from "@tanstack/react-start";
import { getSql } from "../db.ts";
import { completeReset, issueReset, verifyReset } from "./password-reset-core.ts";

export const requestPasswordReset = createServerFn({ method: "POST" })
  .validator((raw: { email?: string }) => ({ email: String(raw?.email ?? "") }))
  .handler(async ({ data }) => issueReset(await getSql(), data.email));

export const confirmPasswordReset = createServerFn({ method: "POST" })
  .validator((raw: { email?: string; code?: string; password?: string }) => ({
    email: String(raw?.email ?? ""),
    code: String(raw?.code ?? ""),
    password: String(raw?.password ?? ""),
  }))
  .handler(async ({ data }) => {
    if (!/^[a-f0-9]{64}$/.test(data.code)) throw new Error("Verify your email code first.");
    return completeReset(await getSql(), data.email, data.code, data.password);
  });

export const verifyPasswordCode = createServerFn({method:"POST"})
  .validator((raw:{email:string;code:string})=>({email:String(raw?.email??""),code:String(raw?.code??"")}))
  .handler(async ({data})=>verifyReset(await getSql(),data.email,data.code));
