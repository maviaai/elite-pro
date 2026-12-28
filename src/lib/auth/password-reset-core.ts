import { createHash, randomInt, timingSafeEqual } from "node:crypto";
import { hashPassword } from "better-auth/crypto";

const MAX_REQUESTS = 5;
const MAX_ATTEMPTS = 5;

export interface ResetSql {
  <T = Record<string, unknown>>(strings: TemplateStringsArray, ...values: unknown[]): Promise<T[]>;
}

export function hashResetCode(email: string, code: string) {
  return createHash("sha256").update(`${email.trim().toLowerCase()}:${code}`).digest("hex");
}

function codesMatch(left: string, right: string) {
  const a = Buffer.from(left);
  const b = Buffer.from(right);
  return a.length === b.length && timingSafeEqual(a, b);
}

function freshCode() {
  return String(randomInt(0, 100_000_000)).padStart(8, "0");
}

export function mailConfigured() {
  return Boolean(process.env.RESEND_API_KEY?.trim());
}

/** Production (including Vercel) must never reveal a reset code. */
export function allowDevCode() {
  return process.env.VERCEL !== "1" && process.env.NODE_ENV !== "production";
}

async function deliverCode(to: string, code: string) {
  const key = process.env.RESEND_API_KEY?.trim();
  if (!key) return false;
  const from = process.env.EMAIL_FROM?.trim() || "Trading Pro Elite <onboarding@resend.dev>";
  const res = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${key}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      from,
      to: [to],
      subject: "Your Trading Pro Elite reset code",
      text: `Your password reset code is ${code}. It expires in 15 minutes. If you did not ask for this, you can ignore the email.`,
    }),
  });
  if (!res.ok) {
    throw new Error("The email provider rejected the reset message. Check RESEND_API_KEY and EMAIL_FROM.");
  }
  return true;
}

export async function issueReset(sql: ResetSql, emailRaw: string) {
  const email = emailRaw.trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    throw new Error("Enter the email on the account");
  }
  const users = await sql<{ id: string }>`select id from "user" where lower(email) = ${email} limit 1`;
  if (!users[0]) throw new Error("No account uses that email");
  const recent = await sql<{ n: number }>`
    select count(*)::int as n from password_resets
    where email = ${email} and created_at > now() - interval '1 hour'
  `;
  if (Number(recent[0]?.n ?? 0) >= MAX_REQUESTS) {
    throw new Error("Too many reset requests. Try again in an hour.");
  }
  const code = freshCode();
  const codeHash = hashResetCode(email, code);
  await sql`delete from password_resets where email = ${email} and expires_at > now()`;
  await sql`
    insert into password_resets (email, code_hash, expires_at)
    values (${email}, ${codeHash}, now() + interval '15 minutes')
  `;
  const sent = await deliverCode(email, code);
  if (!sent) {
    if (!allowDevCode()) {
      await sql`delete from password_resets where email = ${email} and code_hash = ${codeHash}`;
      throw new Error("Password reset email is not configured. An administrator must set RESEND_API_KEY and EMAIL_FROM.");
    }
    return { delivered: false as const, devCode: code };
  }
  return { delivered: true as const, devCode: null };
}

export async function completeReset(sql: ResetSql, emailRaw: string, codeRaw: string, password: string) {
  const email = emailRaw.trim().toLowerCase();
  const code = codeRaw.trim();
  if (!/^\d{8}$/.test(code)) throw new Error("Enter the 8-digit code");
  if (password.length < 8) throw new Error("Use at least 8 characters");
  const rows = await sql<{ id: number; code_hash: string; attempts: number }>`
    select id, code_hash, attempts from password_resets
    where email = ${email} and expires_at > now()
    order by id desc
    limit 1
  `;
  const row = rows[0];
  if (!row) throw new Error("That code has expired. Request a new one.");
  if (row.attempts >= MAX_ATTEMPTS) {
    await sql`delete from password_resets where id = ${row.id}`;
    throw new Error("Too many attempts. Request a new code.");
  }
  if (!codesMatch(row.code_hash, hashResetCode(email, code))) {
    await sql`update password_resets set attempts = attempts + 1 where id = ${row.id}`;
    throw new Error("That code does not match");
  }
  const users = await sql<{ id: string }>`select id from "user" where lower(email) = ${email} limit 1`;
  if (!users[0]) throw new Error("No account uses that email");
  const hashed = await hashPassword(password);
  const updated = await sql`
    update "account"
    set password = ${hashed}, "updatedAt" = now()
    where "userId" = ${users[0].id} and "providerId" = 'credential'
    returning id
  `;
  if (!updated.length) throw new Error("This account uses Google sign-in and has no password to reset");
  await sql`delete from "session" where "userId" = ${users[0].id}`;
  await sql`delete from password_resets where email = ${email}`;
  return { ok: true as const };
}
