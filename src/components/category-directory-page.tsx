import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Factory, Tags, Search, ArrowUpRight } from "lucide-react";
import { Breadcrumbs } from "@/components/breadcrumbs";
import { directoryHref, getDirectoryFacets, parseDirectoryInput, selectDirectoryPage } from "@/lib/queries/category-directory";
import type { CategoryKind, DirectoryInput, DirectoryOptions } from "@/lib/queries/category-directory";

const labels = { maker: "メーカー", genre: "ジャンル" } as const;
const defaults: DirectoryOptions = { page: 1, query: "", sort: "works" };

export function categoryDirectoryMetadata(kind: CategoryKind, input: DirectoryInput): Metadata {
  const options = parseDirectoryInput(input);
  const filtered = !options || Boolean(options.query) || options.sort !== "works";
  return {
    title: `${labels[kind]}一覧${options && options.page > 1 ? `｜${options.page}ページ` : ""}`,
    description: `${labels[kind]}を名前で検索し、公開作品数順・名前順で探せます。`,
    alternates: { canonical: directoryHref(kind, options ?? defaults) },
    robots: filtered ? { index: false, follow: true } : { index: true, follow: true },
  };
}

export async function CategoryDirectoryPage({ kind, input }: { kind: CategoryKind; input: DirectoryInput }) {
  const options = parseDirectoryInput(input);
  if (!options) notFound();
  const label = labels[kind];
  const path = directoryHref(kind, defaults);
  const Icon = kind === "maker" ? Factory : Tags;
  let result: ReturnType<typeof selectDirectoryPage> | null = null;
  try { result = selectDirectoryPage(await getDirectoryFacets(kind), options); }
  catch { /* Render a retry instead of a misleading empty directory. */ }
  if (result && options.page > result.totalPages) notFound();
  const href = (page: number) => directoryHref(kind, { ...options, page });
  return <main className="mx-auto max-w-6xl px-5 py-10 sm:py-12">
    <Breadcrumbs items={[{ name: "トップ", href: "/" }, { name: `${label}一覧` }]} />
    <nav aria-label="カテゴリの種類" className="mt-6 flex gap-2">
      {(["genre", "maker"] as const).map(type => <Link key={type} href={directoryHref(type, defaults)} aria-current={kind === type ? "page" : undefined}
        className={`rounded-full border px-5 py-2.5 text-sm font-bold ${kind === type ? "border-violet-400/40 bg-violet-500/15 text-violet-200" : "border-slate-700 text-slate-400 hover:border-violet-500 hover:text-white"}`}>{labels[type]}</Link>)}
    </nav>
    <h1 className="mt-7 text-3xl font-black">{label}一覧</h1>
    <p className="mt-3 text-sm leading-6 text-slate-400">名前で絞り込み、作品数や名前順から探せます。</p>
    <form action={path} method="get" role="search" aria-label={`${label}を探す`} className="mt-7 grid gap-3 rounded-2xl border border-slate-800 bg-slate-900/40 p-4 sm:grid-cols-[minmax(0,1fr)_auto_auto] sm:items-end">
      <label className="min-w-0 text-sm font-semibold text-slate-300">{label}名
        <span className="relative mt-2 block"><Search aria-hidden="true" className="pointer-events-none absolute left-3 top-3.5 size-4 text-slate-500" />
          <input name="q" type="search" maxLength={80} defaultValue={options.query} placeholder={`${label}名を入力`} className="min-h-12 w-full min-w-0 rounded-xl border border-slate-700 bg-slate-950 py-3 pl-10 pr-3 text-base text-white outline-none focus:border-violet-400" /></span>
      </label>
      <label className="text-sm font-semibold text-slate-300">並び順
        <select name="sort" defaultValue={options.sort} className="mt-2 min-h-12 w-full rounded-xl border border-slate-700 bg-slate-950 px-3 text-base text-white outline-none focus:border-violet-400">
          <option value="works">作品数が多い順</option><option value="name">名前順</option>
        </select>
      </label>
      <button type="submit" className="min-h-12 rounded-xl bg-violet-600 px-6 py-3 font-bold text-white hover:bg-violet-500">絞り込む</button>
    </form>
    <div className="mt-5 flex flex-wrap items-center justify-between gap-3 text-sm text-slate-400">
      <p role="status">{result ? result.total ? `${result.total.toLocaleString()}${label}中 ${result.offset + 1}–${result.offset + result.items.length}件` : `該当する${label}は0件です` : "一覧を取得できませんでした"}</p>
      {(options.query || options.sort !== "works") && <Link href={path} className="inline-flex min-h-11 items-center text-violet-300 underline underline-offset-4">条件をリセット</Link>}
    </div>
    {result === null ? <div role="alert" className="mt-5 rounded-xl border border-amber-800 bg-amber-950/30 p-6 text-center text-amber-200">
      <p>一時的に一覧を表示できません。時間をおいて再度お試しください。</p>
      <a href={href(options.page)} className="mt-4 inline-flex min-h-11 items-center rounded-lg bg-amber-200 px-5 py-3 font-bold text-amber-950">再試行</a>
    </div> : result.items.length ? <>
      <ul aria-label={`${label}の検索結果`} className="mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {result.items.map(item => <li key={item.name}><Link href={`/${kind}/${encodeURIComponent(item.name)}`} className="group flex h-full min-w-0 items-center gap-3 rounded-xl border border-slate-800 bg-slate-900/40 p-5 hover:border-violet-500 focus-visible:outline-2 focus-visible:outline-violet-400">
          <Icon aria-hidden="true" className="size-5 shrink-0 text-violet-400" />
          <div className="min-w-0 flex-1"><p className="break-words font-bold text-slate-100">{item.name}</p><p className="mt-1 text-xs text-slate-400">{item.work_count.toLocaleString()}作品</p></div>
          <ArrowUpRight aria-hidden="true" className="size-4 shrink-0 text-slate-600 group-hover:text-violet-300" />
        </Link></li>)}
      </ul>
      {result.totalPages > 1 && <nav aria-label={`${label}一覧のページ`} className="mt-8 flex flex-wrap items-center justify-center gap-3">
        {options.page > 1 && <Link href={href(options.page - 1)} rel="prev" className="rounded-lg bg-slate-800 px-4 py-3 text-sm">前のページ</Link>}
        <span className="text-sm text-slate-400">{options.page} / {result.totalPages}ページ</span>
        {options.page < result.totalPages && <Link href={href(options.page + 1)} rel="next" className="rounded-lg bg-violet-600 px-4 py-3 text-sm font-bold">次のページ</Link>}
      </nav>}
    </> : <div className="mt-5 rounded-xl border border-dashed border-slate-700 px-5 py-12 text-center text-slate-400">
      <p>{options.query ? `「${options.query}」に一致する${label}は見つかりませんでした。別の名前や短い言葉でお試しください。` : `公開中の${label}情報はまだありません。`}</p>
    </div>}
  </main>;
}
