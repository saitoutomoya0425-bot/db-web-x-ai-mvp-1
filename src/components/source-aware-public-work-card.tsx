"use client";

import Link from "next/link";
import { UserRound } from "lucide-react";
import { creatorHref } from "@/lib/myfans/creator-directory";
import { PublicWorkCard } from "@/components/public-work-card";
import { currentListViewKey, writeListViewState } from "@/lib/list-view-state";
import { myFansMediaTypeLabel } from "@/lib/myfans/public-ui";
import type { SourceAwarePublicWork } from "@/lib/public-catalog/source-aware";

function priceLabel(priceJpy: number | null) {
  return priceJpy === null ? null : new Intl.NumberFormat("ja-JP", {
    style: "currency",
    currency: "JPY",
    maximumFractionDigits: 0,
  }).format(priceJpy);
}

export function SourceAwarePublicWorkCard({
  work,
  rank,
  count,
}: {
  work: SourceAwarePublicWork;
  rank?: number;
  count?: number;
}) {
  if (work.source === "fanza") {
    return <PublicWorkCard work={work.legacyWork} rank={rank} count={count} />;
  }
  const price = priceLabel(work.priceJpy);
  const mediaType = myFansMediaTypeLabel(work.mediaType);
  return (
    <article className="overflow-hidden rounded-2xl border border-white/10 bg-white/[0.035]" data-source="myfans">
    <Link
      href={work.detailHref}
      onClick={() => writeListViewState(currentListViewKey(), {
        scrollY: window.scrollY,
        selectedCode: work.stableIdentity,
      })}
      className="group block transition hover:bg-white/[0.04]"
    >
      <div className="relative grid aspect-[4/3] place-items-center overflow-hidden bg-slate-950/80 px-4 text-center sm:aspect-[4/3]">
        {rank && <span className="absolute left-2 top-2 grid size-5 place-items-center rounded-full bg-white/90 text-[9px] font-bold text-slate-950 shadow-lg">#{rank}</span>}
        <div className="text-slate-600">
          <UserRound aria-hidden="true" className="mx-auto size-10" />
          <p className="mt-3 line-clamp-2 text-sm font-medium text-slate-400">{work.creatorName}</p>
        </div>
      </div>
      <div className="space-y-2 p-3.5">
        <div className="flex items-center justify-between gap-2">
          <span className="inline-flex rounded-full border border-violet-400/20 bg-violet-400/10 px-2 py-1 text-xs font-bold text-violet-200">{work.sourceBadge}</span>
          {price && <span className="text-xs font-medium text-slate-300">{price}</span>}
        </div>
        <h3 className="line-clamp-2 min-h-11 text-sm font-semibold leading-5 text-slate-100">{work.title}</h3>
        <div className="space-y-1 text-xs leading-4 text-slate-400">

          {mediaType && <p className="text-slate-500"><span className="mr-1 text-slate-600">形式</span>{mediaType}</p>}
          {typeof count === "number" && <p className="text-slate-500">{count}</p>}
        </div>
      </div>
    </Link>
    <Link href={creatorHref(work.creatorProfileSlug)} className="block border-t border-white/5 px-3.5 py-3 text-sm text-violet-300 hover:bg-violet-500/10"><span className="line-clamp-1">{work.creatorName}</span><span className="mt-1 block text-xs text-slate-400">クリエイターの作品一覧</span></Link>
    </article>
  );
}
