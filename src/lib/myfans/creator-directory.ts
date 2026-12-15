import type { MyFansPublicWork } from "./public-ui.ts";
import { resolveMyFansCreatorImages, type MyFansCreatorImages } from "./creator-images.ts";

export type PublicCreator = {
  slug: string;
  name: string;
  href: string;
  source: "MyFans";
  images: MyFansCreatorImages | null;
};

export function isCreatorSlug(value: unknown): value is string {
  return typeof value === "string" && value.length > 0 && value.length <= 200
    && value.trim() === value && !/[\u0000-\u0020/\\?#]/u.test(value)
    && value !== "." && value !== "..";
}

export function creatorHref(slug: string) {
  if (!isCreatorSlug(slug)) throw new Error("INVALID_CREATOR_SLUG");
  return `/creators/myfans/${encodeURIComponent(slug)}`;
}

// Rows arrive in creator_profile_slug order. Paging advances past the last
// displayed creator, not past a work: a prolific creator cannot be duplicated
// on the next directory page. No total work count is inferred from this sample.
export function creatorDirectoryPage(works: readonly Pick<MyFansPublicWork, "creatorProfileSlug" | "creatorName">[], limit: number, sourceHasMore: boolean) {
  const unique = new Map<string, PublicCreator>();
  for (const work of works) {
    if (!isCreatorSlug(work.creatorProfileSlug)) throw new Error("INVALID_CREATOR_SLUG");
    if (!unique.has(work.creatorProfileSlug)) unique.set(work.creatorProfileSlug, {
      slug: work.creatorProfileSlug,
      name: work.creatorName,
      href: creatorHref(work.creatorProfileSlug),
      source: "MyFans",
      images: resolveMyFansCreatorImages(work.creatorProfileSlug),
    });
  }
  const creators = [...unique.values()].slice(0, limit);
  const hasMore = unique.size > limit || sourceHasMore;
  return { creators, nextAfter: hasMore ? creators.at(-1)?.slug ?? null : null };
}

export function cleanCreatorQuery(value: unknown) {
  return typeof value === "string" ? value.replace(/[,%*()\\]/g, " ").replace(/\s+/g, " ").trim().slice(0, 100) : "";
}
