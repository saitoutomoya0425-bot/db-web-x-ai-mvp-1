import Link from "next/link";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Breadcrumbs } from "@/components/breadcrumbs";
import { CatalogSections } from "@/components/catalog-sections";
import { SourceAwarePaginatedWorkGrid } from "@/components/source-aware-paginated-work-grid";
import { isMyFansPublicEnabled } from "@/lib/myfans/public-feature";
import { cleanCreatorQuery } from "@/lib/myfans/creator-directory";
import { isMyFansPublicPostId } from "@/lib/myfans/public-ui";
import { getMyFansPublicCatalogPage, searchMyFansPublicWorksPage } from "@/lib/queries/myfans-public";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "個人作品を探す", robots: { index: false, follow: true } };

export default async function CreatorWorksPage({ searchParams }: { searchParams: Promise<{ q?: string; after?: string }> }) {
  if (!isMyFansPublicEnabled()) notFound();
  const params = await searchParams;
  const q = cleanCreatorQuery(params.q);
  if (params.after && !isMyFansPublicPostId(params.after)) notFound();
  const all = q ? await searchMyFansPublicWorksPage(q, { limit: 25, after: params.after })
    : await getMyFansPublicCatalogPage({ limit: 25, after: params.after });
  const works = all.slice(0, 24);
  const next = new URLSearchParams({ ...(q ? { q } : {}), after: works.at(-1)?.externalPostId ?? "" });
  return <main className="mx-auto max-w-6xl px-5 py-8 sm:py-12">
    <Breadcrumbs items={[{ name: "トップ", href: "/" }, { name: "個人クリエイター", href: "/creators" }, { name: "個人作品" }]} />
    <div className="mt-6"><CatalogSections active="creators" q={q} /></div>
    <h1 className="mt-8 text-3xl font-black">個人作品を探す</h1>
    <p className="mt-3 text-base leading-7 text-slate-400">MyFansの作品タイトル・クリエイター名で検索できます。</p>
    <form action="/creators/works" role="search" aria-label="個人作品検索" className="mt-6 flex max-w-2xl gap-2">
      <label htmlFor="creator-work-search" className="sr-only">作品タイトル・クリエイター名</label>
      <input id="creator-work-search" name="q" defaultValue={q} maxLength={100} placeholder="作品タイトル・クリエイター名" className="min-w-0 flex-1 rounded-xl border border-slate-700 bg-slate-900 px-4 py-3 text-base" />
      <button className="rounded-xl bg-violet-600 px-5 font-bold">検索</button>
    </form>
    <Link href="/creators" className="mt-5 inline-flex min-h-11 items-center text-sm text-violet-300 underline underline-offset-4">クリエイター一覧を見る</Link>
    {q && <p className="mt-5 text-slate-300">「{q}」の検索結果</p>}
    <SourceAwarePaginatedWorkGrid works={works} nextHref={all.length > 24 ? `/creators/works?${next}` : null} className="mt-8" emptyMessage="一致する個人作品が見つかりませんでした。" />
  </main>;
}
