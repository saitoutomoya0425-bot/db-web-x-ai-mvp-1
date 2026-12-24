import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Breadcrumbs } from "@/components/breadcrumbs";
import { EntityWorkResults } from "@/components/entity-work-results";
import { getCatalogWorks } from "@/lib/queries/catalog";
import { getTagWorks } from "@/lib/queries/discovery";
import { decodeEntityName, ENTITY_PAGE_SIZE, entityPageHref, parseEntityPage, type EntitySearchParams } from "@/lib/queries/entity-page-navigation";
import type { WorkDetail } from "@/types/database";

type EntityType = "genre" | "maker" | "series" | "tag";
const labels = { genre: "ジャンル", maker: "メーカー", series: "シリーズ", tag: "タグ" };

function state(type: EntityType, rawName: string, input: EntitySearchParams) {
  const name = decodeEntityName(rawName);
  const page = parseEntityPage(input.page);
  if (!name || name.length > 200 || page === null) notFound();
  return { name, page, path: `/${type}/${encodeURIComponent(name)}` };
}

export function entityWorkMetadata(type: EntityType, rawName: string, input: EntitySearchParams): Metadata {
  const { name, page, path } = state(type, rawName, input);
  return { title: `${name}の作品${page > 1 ? `（${page}ページ）` : ""}`,
    description: `${name}の公開作品を一覧で紹介します。`,
    alternates: { canonical: entityPageHref(path, page) } };
}

export async function EntityWorkPage({ type, rawName, input }: { type: EntityType; rawName: string; input: EntitySearchParams }) {
  const { name, page, path } = state(type, rawName, input);
  let works: WorkDetail[] | null = null;
  try {
    works = type === "tag"
      ? await getTagWorks(name, ENTITY_PAGE_SIZE + 1, (page - 1) * ENTITY_PAGE_SIZE)
      : await getCatalogWorks({ [type]: name, limit: ENTITY_PAGE_SIZE + 1, offset: (page - 1) * ENTITY_PAGE_SIZE });
  } catch {
    console.error("Entity work list query failed");
  }
  if (works && !works.length) notFound();
  const hasNext = Boolean(works && works.length > ENTITY_PAGE_SIZE);
  return <main className="mx-auto max-w-7xl px-5 py-12">
    <Breadcrumbs items={[{ name: "トップ", href: "/" }, { name: labels[type], ...(type === "genre" ? { href: "/genres" } : type === "maker" ? { href: "/makers" } : {}) }, { name }]} />
    <h1 className="mt-6 text-3xl font-black">{name}の作品</h1>
    <EntityWorkResults works={works?.slice(0, ENTITY_PAGE_SIZE) ?? null} path={path} page={page} hasNext={hasNext} />
  </main>;
}
