"use client";

import Link from "next/link";
import { ArrowUpRight } from "lucide-react";
import { MyFansWorkArtwork } from "@/components/myfans-work-artwork";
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
    <article className="flex min-w-0 flex-col overflow-hidden rounded-2xl border border-white/10 bg-white/[0.035] transition hover:border-violet-400/40" data-source="myfans">
    <Link
      href={work.detailHref}
      onClick={() => writeListViewState(currentListViewKey(), {
        scrollY: window.scrollY,
        selectedCode: work.stableIdentity,
      })}
      className="group block flex-1 rounded-t-2xl transition hover:bg-white/[0.04] focus-visible:outline focus-visible:outline-2 focus-visible:outline-violet-300"
    >
      <div className="relative">
        <MyFansWorkArtwork thumbnail={work.thumbnail} title={work.title} />
        {rank && <span className="absolute left-2 top-2 grid size-5 place-items-center rounded-full bg-white/90 text-[9px] font-bold text-slate-950 shadow-lg">#{rank}</span>}
        {mediaType && <span className="absolute bottom-2 right-2 rounded-md bg-slate-950/90 px-2 py-1 text-[11px] font-medium text-slate-200">{mediaType}</span>}
      </div>
      <div className="space-y-2.5 p-3 sm:p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="inline-flex rounded-full border border-violet-400/20 bg-violet-400/10 px-2 py-1 text-xs font-bold text-violet-200">{work.sourceBadge}</span>
          {price && <span className="shrink-0 text-sm font-bold tabular-nums text-slate-100">{price}</span>}
        </div>
        <h3 className="line-clamp-2 min-h-10 break-words text-sm font-semibold leading-5 text-slate-100">{work.title}</h3>
        {typeof count === "number" && <p className="text-xs text-slate-500">{count}</p>}
      </div>
    </Link>
    <Link href={creatorHref(work.creatorProfileSlug)} aria-label={`${work.creatorName}の作品一覧`} className="flex min-h-11 items-center justify-between gap-2 border-t border-white/5 px-3 py-3 text-xs text-violet-200 hover:bg-violet-500/10 focus-visible:outline focus-visible:outline-2 focus-visible:outline-violet-300 sm:px-4 sm:text-sm"><span className="line-clamp-1 break-all">{work.creatorName}</span><ArrowUpRight aria-hidden="true" className="size-4 shrink-0" /></Link>
    </article>
  );
}
