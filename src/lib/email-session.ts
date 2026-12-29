const BEARER_KEY = "grok-auth.bearer-token";

type AuthResult = {
  data?: { twoFactorRedirect?:boolean; token?: string | null; user?: { id?: string } | null } | null;
  error?: { message?: string; code?: string } | null;
};

function rememberToken(token: string | null | undefined) {
  // On the deployed site use the HttpOnly session cookie; keep bearer tokens
  // only for the Grok sandbox whose iframe cookies are partitioned.
  if (
    !token ||
    typeof window === "undefined" ||
    !window.location.hostname.endsWith(".grok-sandbox.com")
  )
    return;
  try {
    sessionStorage.setItem(BEARER_KEY, token);
  } catch {
    /* private mode */
  }
}

function messageOf(
  error: { message?: string; code?: string } | null | undefined,
) {
  if (error?.code === "USER_ALREADY_EXISTS_USE_ANOTHER_EMAIL")
    return "That email already has an account. Log in instead.";
  if (error?.code === "INVALID_EMAIL_OR_PASSWORD")
    return "Email or password does not match.";
  if(error?.code==="EMAIL_NOT_VERIFIED")return "Verify your email before signing in.";
  if(error?.code==="TOO_MANY_REQUESTS")return "Too many attempts. Wait a minute and try again.";
  return "Unable to access your account. Check your details and try again.";
}

/** Email/password against this app's Better Auth. Keeps the preview bearer token. */
export async function emailSession(
  path: "sign-in/email" | "sign-up/email",
  body: Record<string, unknown>,
) {
  const { authClient } = await import("@/lib/auth/client");
  const email = String(body.email ?? "")
    .trim()
    .toLowerCase();
  const password = String(body.password ?? "");
  const capture = (ctx: { response?: Response; data?: { token?: string } }) => {
    rememberToken(
      ctx.response?.headers?.get("set-auth-token") || ctx.data?.token,
    );
  };
  const result = (
    path === "sign-up/email"
      ? await authClient.signUp.email({
          name: String(body.name ?? "Trader"),
          email,
          password,
          fetchOptions: { onSuccess: capture },
        })
      : await authClient.signIn.email({
          email,
          password,
          rememberMe: body.rememberMe !== false,
          fetchOptions: { onSuccess: capture },
        })
  ) as AuthResult;
  if (result.error) throw new Error(messageOf(result.error));
  if(result.data?.twoFactorRedirect) return "challenge";
  rememberToken(result.data?.token);
  const session = await authClient.getSession();
  if (!session.data?.user) {
    throw new Error(
      "The account was saved, but this browser did not keep the session. Log in with the same email.",
    );
  }
}
