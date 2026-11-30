"use client";
import Link from "next/link";

export default function CreatorsError({ reset }: { reset: () => void }) {
  return <main className="mx-auto max-w-3xl px-5 py-16 text-center"><h1 className="text-2xl font-bold">クリエイター情報を読み込めませんでした</h1><p className="mt-4 text-slate-400">時間をおいてもう一度お試しください。</p><div className="mt-7 flex justify-center gap-4"><button onClick={reset} className="rounded-xl bg-violet-600 px-5 py-3 font-bold">もう一度読み込む</button><Link href="/" className="rounded-xl border border-white/15 px-5 py-3">トップへ</Link></div></main>;
}
