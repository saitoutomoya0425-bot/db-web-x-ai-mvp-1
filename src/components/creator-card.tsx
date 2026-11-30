import Link from "next/link";
import type { PublicCreator } from "@/lib/myfans/creator-directory";

export function CreatorCard({ creator }: { creator: PublicCreator }) {
  return <Link href={creator.href} className="group flex min-w-0 gap-4 rounded-2xl border border-white/10 bg-white/[0.035] p-5 transition hover:border-violet-400/40 hover:bg-violet-500/10">
    <span aria-hidden="true" className="grid size-14 shrink-0 place-items-center rounded-2xl bg-violet-500/15 text-2xl font-bold text-violet-200">{Array.from(creator.name)[0]}</span>
    <div className="min-w-0">
      <p className="text-xs font-semibold text-violet-300">{creator.source}</p>
      <h2 className="mt-1 break-words text-base font-bold leading-6 text-slate-100">{creator.name}</h2>
      <p className="mt-2 text-sm text-slate-400 group-hover:text-violet-200">公開作品を見る</p>
    </div>
  </Link>;
}
