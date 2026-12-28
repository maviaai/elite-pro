import { createHash, randomBytes, randomInt, timingSafeEqual } from "node:crypto";
import { hashPassword } from "better-auth/crypto";

const MAX_REQUESTS = 5;
const MAX_ATTEMPTS = 5;

export interface ResetSql {
  <T = Record<string, unknown>>(
    strings: TemplateStringsArray,
    ...values: unknown[]
  ): Promise<T[]>;
}

export function hashResetCode(email: string, code: string) {
  return createHash("sha256")
    .update(`${email.trim().toLowerCase()}:${code}`)
    .digest("hex");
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
  return Boolean(process.env.RESEND_API_KEY?.trim() && process.env.EMAIL_FROM?.trim());
}

/** Production (including Vercel) must never reveal a reset code. */
export function allowDevCode() {
  return (
    !process.env.VERCEL &&
    process.env.NODE_ENV !== "production" &&
    !process.env.DATABASE_URL?.trim() &&
    !process.env.POSTGRES_URL?.trim()
  );
}

async function deliverCode(to: string, code: string) {
  const key = process.env.RESEND_API_KEY?.trim();
  if (!key || !mailConfigured()) return false;
  const from =
    process.env.EMAIL_FROM?.trim() ||
    "Elite Pro <onboarding@resend.dev>";
  const res = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${key}`,
      "Content-Type": "application/json",
    },
    signal: AbortSignal.timeout(10000),
    body: JSON.stringify({
      from,
      to: [to],
      subject: "Your Elite Pro reset code",
      text: `Your password reset code is ${code}. It expires in 15 minutes. If you did not ask for this, you can ignore the email.`,
    }),
  });
  if (!res.ok) {
    throw new Error(
      "Password reset email is temporarily unavailable. Please try again later.",
    );
  }
  return true;
}

export async function issueReset(sql: ResetSql, emailRaw: string) {
  const email = emailRaw.trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    throw new Error("Enter the email on the account");
  }
  if (!mailConfigured() && !allowDevCode())
    throw new Error("Password reset email is not configured. Contact support.");
  // Do not reveal whether a person has an account or uses social login.
  const users = await sql<{ id: string }>`
    select u.id from "user" u join "account" a on a."userId" = u.id
    where lower(u.email) = ${email} and a."providerId" = 'credential' limit 1
  `;
  if (!users[0]) return { delivered: true as const, devCode: null };
  const recent = await sql<{ n: number }>`
    select count(*)::int as n from password_resets
    where email = ${email} and created_at > now() - interval '1 hour'
  `;
  if (Number(recent[0]?.n ?? 0) >= MAX_REQUESTS) {
    throw new Error("Too many reset requests. Try again in an hour.");
  }
  const code = freshCode();
  const codeHash = hashResetCode(email, code);
  // Retain previous requests for rate counting; expire rather than delete them.
  await sql`update password_resets set expires_at = now() where email = ${email} and expires_at > now()`;
  await sql`delete from password_resets where created_at < now() - interval '1 day'`;
  await sql`
    insert into password_resets (email, code_hash, expires_at)
    values (${email}, ${codeHash}, now() + interval '15 minutes')
  `;
  let sent: boolean;
  try {
    sent = await deliverCode(email, code);
  } catch (err) {
    await sql`update password_resets set expires_at = now() where email = ${email} and code_hash = ${codeHash}`;
    throw err;
  }
  if (!sent) {
    if (!allowDevCode()) {
      await sql`delete from password_resets where email = ${email} and code_hash = ${codeHash}`;
      throw new Error(
        "Password reset email is not configured. An administrator must set RESEND_API_KEY and EMAIL_FROM.",
      );
    }
    return { delivered: false as const, devCode: code };
  }
  return { delivered: true as const, devCode: null };
}

export async function verifyReset(sql: ResetSql, rawEmail: string, rawCode: string) {
  const email = rawEmail.trim().toLowerCase();
  const code = rawCode.trim();
  if (!/^\d{8}$/.test(code)) throw new Error("Enter the 8-digit code");
  const ticket = randomBytes(32).toString("hex");
  const expected = hashResetCode(email,code);
  const replacement = hashResetCode(email,ticket);
  const result = await sql<{valid:boolean}>`
    update password_resets
    set attempts = case when code_hash = ${expected} then 0 else attempts + 1 end,
        expires_at = case when code_hash = ${expected} then now() + interval '5 minutes' else expires_at end,
        code_hash = case when code_hash = ${expected} then ${replacement} else code_hash end
    where id = (select max(id) from password_resets where email = ${email})
      and expires_at > now() and attempts < ${MAX_ATTEMPTS}
    returning code_hash = ${replacement} as valid
  `;
  if (!result[0]?.valid) throw new Error("Invalid or expired code. Check your email or request another code.");
  return ticket;
}

export async function completeReset(
  sql: ResetSql,
  emailRaw: string,
  codeRaw: string,
  password: string,
) {
  const email = emailRaw.trim().toLowerCase();
  const code = codeRaw.trim();
  if (!/^(?:\d{8}|[a-f0-9]{64})$/.test(code)) throw new Error("Invalid reset code");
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
    await sql`update password_resets set expires_at = now() where id = ${row.id}`;
    throw new Error("Too many attempts. Request a new code.");
  }
  if (!codesMatch(row.code_hash, hashResetCode(email, code))) {
    await sql`update password_resets set attempts = attempts + 1 where id = ${row.id} and attempts < ${MAX_ATTEMPTS} and expires_at > now()`;
    throw new Error("That code does not match");
  }
  if (password.length > 128) throw new Error("Use no more than 128 characters");
  const hashed = await hashPassword(password);
  // Claim the code and update the credential in one statement. Concurrent
  // requests cannot both consume a valid code, and a failed update rolls back.
  const updated = await sql<{ id: string }>`
    with consumed as (
      update password_resets set expires_at = now()
      where id = ${row.id} and code_hash = ${row.code_hash}
        and expires_at > now() and attempts < ${MAX_ATTEMPTS}
      returning email
    ), changed as (
      update "account" a set password = ${hashed}, "updatedAt" = now()
      from "user" u, consumed c
      where lower(u.email) = c.email and a."userId" = u.id and a."providerId" = 'credential'
      returning a."userId"
    ), revoked as (
      delete from "session" s using changed c where s."userId" = c."userId"
    )
    select "userId" as id from changed
  `;
  if (!updated.length)
    throw new Error("That code has expired. Request a new one.");
  return { ok: true as const };
}
