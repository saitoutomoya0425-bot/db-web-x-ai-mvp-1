import Link from "next/link";
import { WorkGrid } from "@/components/work-grid";
import type { WorkDetail } from "@/types/database";
import { entityPageHref, MAX_ENTITY_PAGE } from "@/lib/queries/entity-page-navigation";

export function EntityWorkResults({ works, path, page, hasNext, query, sort }: {
  works: WorkDetail[] | null; path: string; page: number; hasNext: boolean; query?: string; sort?: string;
}) {
  const href = (target: number) => entityPageHref(path, target, { query, sort });
  if (works === null) return <div role="alert" className="mt-8 rounded-xl border border-amber-800 bg-amber-950/30 p-5 text-center text-amber-200">
    <p>一時的に作品一覧を表示できません。時間をおいて再度お試しください。</p>
    <a href={href(page)} className="mt-4 inline-flex rounded-lg bg-amber-200 px-4 py-2 text-sm font-bold text-amber-950">再試行</a>
  </div>;
  return <div className="mt-6">
    {works.length ? <WorkGrid works={works} /> : <p className="rounded-xl border border-dashed border-slate-700 py-16 text-center text-slate-500">条件に一致する作品はありません。</p>}
    {(page > 1 || hasNext) && <nav aria-label="作品一覧のページ" className="mt-8 flex items-center justify-center gap-4">
      {page > 1 && <Link href={href(page - 1)} rel="prev" className="rounded-lg bg-slate-800 px-5 py-3">前のページ</Link>}
      <span className="text-sm text-slate-400">{page}ページ</span>
      {hasNext && page < MAX_ENTITY_PAGE && <Link href={href(page + 1)} rel="next" className="rounded-lg bg-violet-600 px-5 py-3">次のページ</Link>}
    </nav>}
  </div>;
}
