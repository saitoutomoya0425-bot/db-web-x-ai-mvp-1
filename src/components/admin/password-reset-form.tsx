"use client";

import Link from "next/link";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { createClient } from "@/lib/supabase/client";
import {
  changeRecoveryPassword, PASSWORD_MAX_LENGTH, PASSWORD_MIN_LENGTH, readRecoveryCallback,
  RECOVERY_LOGIN_PATH, RESET_PASSWORD_PATH, verifyRecoverySession,
} from "@/lib/auth/password-recovery";

type State = "checking" | "ready" | "invalid" | "success";
const invalidMessage = "再設定リンクを確認できませんでした。期限切れの場合は、新しいメールを送信してください。";

export function PasswordResetForm() {
  const [state, setState] = useState<State>("checking");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const client = useRef<ReturnType<typeof createClient> | null>(null);
  const initialized = useRef<Promise<boolean> | null>(null);
  const submitting = useRef(false);

  useEffect(() => {
    let active = true;
    if (!initialized.current) {
      initialized.current = (async () => {
        const callback = readRecoveryCallback(window.location.hash, window.location.search);
        // Clear secrets before creating the PKCE browser client, which otherwise reads the URL itself.
        window.history.replaceState(null, "", RESET_PASSWORD_PATH);
        client.current = createClient();
        return verifyRecoverySession(client.current.auth, callback);
      })().catch(() => false);
    }
    void initialized.current.then(valid => {
      if (active) setState(valid ? "ready" : "invalid");
    });
    return () => { active = false; };
  }, []);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submitting.current || state !== "ready" || !client.current) return;
    submitting.current = true;
    setLoading(true);
    setError("");
    const formElement = event.currentTarget;
    const form = new FormData(formElement);
    const result = await changeRecoveryPassword(
      client.current.auth, String(form.get("password") ?? ""), String(form.get("confirmation") ?? ""),
    );
    if (result === "success") {
      formElement.reset();
      setState("success");
    } else if (result === "unauthorized") {
      formElement.reset();
      setState("invalid");
    } else {
      setError(result === "mismatch" ? "確認用パスワードが一致していません。"
        : result === "length" ? `${PASSWORD_MIN_LENGTH}文字以上で入力してください。`
        : result === "too-long" ? "パスワードが長すぎます。短くするか、英数字・記号を使ってください。"
        : "変更できませんでした。パスワードの条件を確認するか、新しい再設定メールを送信してください。");
    }
    submitting.current = false;
    setLoading(false);
  }

  return (
    <main className="grid min-h-[calc(100vh-4rem)] place-items-center bg-slate-950 p-5">
      <section className="w-full max-w-sm rounded-2xl border border-slate-800 bg-slate-900 p-7">
        <h1 className="text-xl font-bold">管理者パスワードの再設定</h1>
        {state === "checking" && <p role="status" className="mt-5 text-sm text-slate-300">再設定リンクを確認しています…</p>}
        {state === "invalid" && <div className="mt-5"><p role="alert" className="text-sm text-red-300">{invalidMessage}</p><Link href="/auth/forgot-password" className="mt-5 inline-block text-violet-300 underline">再設定メールを送信する</Link></div>}
        {state === "success" && <div className="mt-5"><p role="status" className="text-sm text-slate-200">パスワードを変更しました。新しいパスワードでログインしてください。</p><Link href={RECOVERY_LOGIN_PATH} className="mt-5 inline-block rounded-lg bg-violet-600 px-4 py-3">ログイン画面へ</Link></div>}
        {state === "ready" && <form onSubmit={submit} className="mt-5">
          <p className="mb-5 text-sm text-slate-300">{PASSWORD_MIN_LENGTH}文字以上で設定してください。英数字・記号を使う場合は{PASSWORD_MAX_LENGTH}文字まで入力できます。</p>
          <label className="block text-sm">新しいパスワード<input name="password" type="password" autoComplete="new-password" minLength={PASSWORD_MIN_LENGTH} maxLength={PASSWORD_MAX_LENGTH} required className="mt-2 h-11 w-full rounded-lg border border-slate-700 bg-slate-950 px-3" /></label>
          <label className="mt-4 block text-sm">新しいパスワード（確認）<input name="confirmation" type="password" autoComplete="new-password" minLength={PASSWORD_MIN_LENGTH} maxLength={PASSWORD_MAX_LENGTH} required className="mt-2 h-11 w-full rounded-lg border border-slate-700 bg-slate-950 px-3" /></label>
          {error && <p role="alert" className="mt-4 text-sm text-red-300">{error}</p>}
          <button disabled={loading} className="mt-6 min-h-11 w-full rounded-lg bg-violet-600 px-4 py-3 font-medium hover:bg-violet-500 disabled:opacity-60">{loading ? "変更しています…" : "パスワードを変更する"}</button>
        </form>}
      </section>
    </main>
  );
}
