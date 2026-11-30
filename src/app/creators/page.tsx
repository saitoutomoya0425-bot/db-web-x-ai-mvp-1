import Link from "next/link";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Users, Search } from "lucide-react";
import { Breadcrumbs } from "@/components/breadcrumbs";
import { CatalogSections } from "@/components/catalog-sections";
import { CreatorCard } from "@/components/creator-card";
import { isMyFansPublicEnabled } from "@/lib/myfans/public-feature";
import { cleanCreatorQuery, isCreatorSlug } from "@/lib/myfans/creator-directory";
import { getPublicCreators } from "@/lib/queries/myfans-creators";

export const dynamic = "force-dynamic";
type Params = { q?: string; after?: string };

export async function generateMetadata({ searchParams }: { searchParams: Promise<Params> }): Promise<Metadata> {
  const { q, after } = await searchParams;
  return { title: "個人クリエイター", description: "MyFansの個人クリエイターを名前から探し、公開作品を一覧できます。",
    alternates: { canonical: "/creators" }, robots: { index: !q && !after, follow: true } };
}

export default async function CreatorsPage({ searchParams }: { searchParams: Promise<Params> }) {
  if (!isMyFansPublicEnabled()) notFound();
  const params = await searchParams;
  const q = cleanCreatorQuery(params.q);
  if (params.after && !isCreatorSlug(params.after)) notFound();
  const result = await getPublicCreators({ q, after: params.after });
  const next = new URLSearchParams({ ...(q ? { q } : {}), ...(result.nextAfter ? { after: result.nextAfter } : {}) });
  return <main className="mx-auto max-w-6xl px-5 py-8 sm:py-12">
    <Breadcrumbs items={[{ name: "トップ", href: "/" }, { name: "個人クリエイター" }]} />
    <div className="mt-6"><CatalogSections active="creators" /></div>
    <section className="mt-8 rounded-3xl border border-violet-400/20 bg-gradient-to-br from-violet-950/60 to-slate-950 px-6 py-8 sm:p-10">
      <p className="flex items-center gap-2 text-sm font-semibold text-violet-300"><Users className="size-5" />MyFans</p>
      <h1 className="mt-3 text-3xl font-black tracking-tight sm:text-4xl">気になるクリエイターから、<br className="hidden sm:block" />作品に出会う。</h1>
      <p className="mt-4 max-w-xl leading-7 text-slate-300">クリエイターごとの公開作品をまとめて探せます。</p>
      <form action="/creators" role="search" aria-label="個人クリエイター検索" className="mt-6 flex max-w-2xl gap-2">
        <label htmlFor="creator-search" className="sr-only">クリエイター名</label>
        <input id="creator-search" name="q" defaultValue={q} placeholder="クリエイター名で探す" maxLength={100} className="min-w-0 flex-1 rounded-xl border border-white/15 bg-slate-950 px-4 py-3 text-base" />
        <button className="flex shrink-0 items-center gap-2 rounded-xl bg-violet-600 px-5 font-bold hover:bg-violet-500"><Search className="size-4" aria-hidden="true" /><span>検索</span></button>
      </form>
      <Link href={q ? `/creators/works?q=${encodeURIComponent(q)}` : "/creators/works"} className="mt-5 inline-flex min-h-11 items-center text-sm font-bold text-violet-200 underline underline-offset-4">個人作品のタイトルから探す</Link>
    </section>
    <div className="mb-5 mt-10 flex flex-wrap items-center justify-between gap-3">
      <h2 className="text-xl font-bold">{q ? `「${q}」のクリエイター` : "クリエイター一覧"}</h2>
      {(q || params.after) && <Link href="/creators" className="text-sm text-violet-300 underline underline-offset-4">一覧の最初へ</Link>}
    </div>
    {result.creators.length ? <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">{result.creators.map(creator => <CreatorCard key={creator.slug} creator={creator} />)}</div>
      : <div className="rounded-2xl border border-dashed border-slate-700 p-8 text-center"><p>{q ? "一致するクリエイターが見つかりませんでした。" : "表示できるクリエイターはありません。"}</p><p className="mt-3 text-sm text-slate-400">公開作品のあるクリエイターを掲載しています。</p></div>}
    {result.nextAfter && <div className="mt-8 text-center"><Link href={`/creators?${next}`} rel="next" className="inline-flex min-h-12 items-center rounded-xl border border-white/15 px-6 font-semibold">次のクリエイターを見る</Link></div>}
  </main>;
}
