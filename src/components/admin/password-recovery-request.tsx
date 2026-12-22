"use client";

import Link from "next/link";
import { useRef, useState, type FormEvent } from "react";
import { createClient } from "@/lib/supabase/client";
import { RECOVERY_LOGIN_PATH, RESET_PASSWORD_PATH } from "@/lib/auth/password-recovery";

export function PasswordRecoveryRequest() {
  const [loading, setLoading] = useState(false);
  const [sent, setSent] = useState(false);
  const [error, setError] = useState("");
  const submitting = useRef(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submitting.current || sent) return;
    submitting.current = true;
    setLoading(true);
    setError("");
    const email = String(new FormData(event.currentTarget).get("email") ?? "").trim();
    try {
      const supabase = createClient();
      const { error: sendError } = await supabase.auth.resetPasswordForEmail(email, {
        redirectTo: `${window.location.origin}${RESET_PASSWORD_PATH}`,
      });
      if (sendError) setError("送信できませんでした。時間をおいて、もう一度お試しください。");
      else setSent(true);
    } catch {
      setError("送信できませんでした。時間をおいて、もう一度お試しください。");
    } finally {
      submitting.current = false;
      setLoading(false);
    }
  }

  return (
    <main className="grid min-h-[calc(100vh-4rem)] place-items-center bg-slate-950 p-5">
      <section className="w-full max-w-sm rounded-2xl border border-slate-800 bg-slate-900 p-7">
        <h1 className="text-xl font-bold">パスワードをお忘れの方</h1>
        {sent ? <p role="status" className="mt-5 text-sm text-slate-200">登録済みのメールアドレスの場合、再設定用の案内が届きます。受信トレイと迷惑メールをご確認ください。</p>
          : <form onSubmit={submit} className="mt-5">
            <p className="mb-5 text-sm text-slate-300">管理者アカウントに登録したメールアドレスを入力してください。</p>
            <label className="block text-sm">メールアドレス<input name="email" type="email" autoComplete="email" maxLength={254} required className="mt-2 h-11 w-full rounded-lg border border-slate-700 bg-slate-950 px-3" /></label>
            {error && <p role="alert" className="mt-4 text-sm text-red-300">{error}</p>}
            <button disabled={loading} className="mt-6 min-h-11 w-full rounded-lg bg-violet-600 px-4 py-3 font-medium hover:bg-violet-500 disabled:opacity-60">{loading ? "送信しています…" : "再設定メールを送信する"}</button>
          </form>}
        <Link href={RECOVERY_LOGIN_PATH} className="mt-6 inline-block text-sm text-violet-300 underline">ログイン画面に戻る</Link>
      </section>
    </main>
  );
}
