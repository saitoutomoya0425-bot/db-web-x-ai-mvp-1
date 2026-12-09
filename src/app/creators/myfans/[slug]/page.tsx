import Link from "next/link";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Breadcrumbs } from "@/components/breadcrumbs";
import { CatalogSections } from "@/components/catalog-sections";
import { SourceAwarePaginatedWorkGrid } from "@/components/source-aware-paginated-work-grid";
import { getPublicCreator, getPublicCreatorWorks } from "@/lib/queries/myfans-creators";
import { isMyFansPublicPostId } from "@/lib/myfans/public-ui";

export const dynamic = "force-dynamic";
type Props = { params: Promise<{ slug: string }>; searchParams: Promise<{ after?: string }> };

export async function generateMetadata({ params, searchParams }: Props): Promise<Metadata> {
  const creator = await getPublicCreator((await params).slug);
  if (!creator) return { title: "クリエイターが見つかりません", robots: { index: false, follow: false } };
  const after = (await searchParams).after;
  return { title: `${creator.name}の作品｜MyFans`, description: `${creator.name}の公開作品を一覧で紹介します。`,
    alternates: { canonical: after ? `${creator.href}?after=${encodeURIComponent(after)}` : creator.href }, robots: { index: !after, follow: true } };
}

export default async function CreatorPage({ params, searchParams }: Props) {
  const { slug } = await params;
  const { after } = await searchParams;
  if (after && !isMyFansPublicPostId(after)) notFound();
  const creator = await getPublicCreator(slug);
  if (!creator) notFound();
  const result = await getPublicCreatorWorks(slug, after);
  return <main className="mx-auto max-w-6xl px-5 py-8 sm:py-12">
    <Breadcrumbs items={[{ name: "トップ", href: "/" }, { name: "個人クリエイター", href: "/creators" }, { name: creator.name }]} />
    <div className="mt-6"><CatalogSections active="creators" /></div>
    <section className="mt-6 flex items-center gap-3 rounded-3xl border border-violet-400/20 bg-gradient-to-br from-violet-950/60 to-slate-950 p-4 sm:mt-8 sm:gap-5 sm:p-9">
      <span aria-hidden="true" className="grid size-12 shrink-0 place-items-center rounded-2xl bg-violet-400/15 text-2xl font-bold text-violet-200 sm:size-20 sm:rounded-3xl sm:text-4xl">{Array.from(creator.name)[0]}</span>
      <div className="min-w-0"><p className="text-sm font-semibold text-violet-300">MyFans · 個人クリエイター</p><h1 className="mt-2 break-words text-2xl font-black sm:text-4xl">{creator.name}</h1><p className="mt-3 text-base text-slate-300">公開作品の一覧</p></div>
    </section>
    <div className="mt-7 flex flex-wrap items-center justify-between gap-3"><h2 className="text-xl font-bold">作品一覧</h2><Link href={after ? creator.href : "/creators"} className="inline-flex min-h-11 items-center text-sm text-violet-300 underline underline-offset-4">{after ? "作品一覧の最初へ" : "ほかのクリエイターを探す"}</Link></div>
    <SourceAwarePaginatedWorkGrid works={result.works} nextHref={result.nextAfter ? `${creator.href}?after=${result.nextAfter}` : null} className="mt-5" emptyMessage="これ以降の公開作品はありません。" />
  </main>;
}
