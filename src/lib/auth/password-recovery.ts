import type { SupabaseClient } from "@supabase/supabase-js";

export const PASSWORD_MIN_LENGTH = 12;
export const PASSWORD_MAX_LENGTH = 72;
export const PASSWORD_MAX_BYTES = 72;
export const RESET_PASSWORD_PATH = "/auth/reset-password";
export const RECOVERY_LOGIN_PATH = "/admin/login?next=%2Fadmin%2Fcontacts";

type RecoveryAuth = Pick<SupabaseClient["auth"],
  "setSession" | "exchangeCodeForSession" | "getUser" | "updateUser" | "signOut">;

export type RecoveryCallback =
  | { kind: "existing" }
  | { kind: "invalid" }
  | { kind: "code"; code: string }
  | { kind: "implicit"; access_token: string; refresh_token: string };

export function readRecoveryCallback(hash: string, search: string): RecoveryCallback {
  const fragment = new URLSearchParams(hash.replace(/^#/, ""));
  const query = new URLSearchParams(search);
  if ([fragment, query].some(params => params.has("error") || params.has("error_code"))) {
    return { kind: "invalid" };
  }
  if (fragment.has("access_token") || fragment.has("refresh_token") || fragment.has("type")) {
    if (query.has("code") || fragment.getAll("type").length !== 1 || fragment.get("type") !== "recovery"
      || fragment.getAll("access_token").length !== 1 || fragment.getAll("refresh_token").length !== 1) {
      return { kind: "invalid" };
    }
    const access_token = fragment.get("access_token")!;
    const refresh_token = fragment.get("refresh_token")!;
    if (!access_token || !refresh_token || access_token.length > 16384 || refresh_token.length > 16384) {
      return { kind: "invalid" };
    }
    return { kind: "implicit", access_token, refresh_token };
  }
  if (query.has("code")) {
    const code = query.get("code")!;
    if (query.getAll("code").length !== 1 || !code || code.length > 4096) return { kind: "invalid" };
    return { kind: "code", code };
  }
  // Ignore unknown parameters; they never become destinations or authorization claims.
  return { kind: "existing" };
}

export async function verifyRecoverySession(auth: RecoveryAuth, callback: RecoveryCallback): Promise<boolean> {
  if (callback.kind === "invalid") return false;
  try {
    if (callback.kind === "implicit") {
      const { error } = await auth.setSession({
        access_token: callback.access_token, refresh_token: callback.refresh_token,
      });
      if (error) return false;
    } else if (callback.kind === "code") {
      const { error } = await auth.exchangeCodeForSession(callback.code);
      if (error) return false;
    }
    // getUser validates against Auth. Never trust the URL, getSession, or user_metadata for a role.
    const { data, error } = await auth.getUser();
    return !error && data.user?.app_metadata?.role === "admin";
  } catch {
    return false;
  }
}

export type PasswordChangeResult = "success" | "length" | "too-long" | "mismatch" | "unauthorized" | "failed";

export async function changeRecoveryPassword(
  auth: RecoveryAuth, password: string, confirmation: string,
): Promise<PasswordChangeResult> {
  if (password.length < PASSWORD_MIN_LENGTH) return "length";
  if (password.length > PASSWORD_MAX_LENGTH || new TextEncoder().encode(password).byteLength > PASSWORD_MAX_BYTES) return "too-long";
  if (password !== confirmation) return "mismatch";
  if (!await verifyRecoverySession(auth, { kind: "existing" })) return "unauthorized";
  try {
    const { error } = await auth.updateUser({ password });
    if (error) return "failed";
  } catch {
    return "failed";
  }
  // A successful change must not be reported as failed if local sign-out has a transient error.
  try { await auth.signOut({ scope: "local" }); } catch { /* The password was already changed. */ }
  return "success";
}
