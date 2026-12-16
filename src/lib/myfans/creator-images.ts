import creatorImageCatalog from "../../../data/myfans-creator-images.json" with { type: "json" };

export type MyFansCreatorImage = {
  src: string;
  width: number;
  height: number;
  bytes: number;
  sha256: string;
};

export type MyFansCreatorImages = {
  slug: string;
  name: string;
  profileUrl: string;
  affiliateCreatorUrl?: string;
  syncedPostUuids: readonly string[];
  avatar?: MyFansCreatorImage;
  cover?: MyFansCreatorImage;
};

export const reviewedMyFansCreatorImages: readonly MyFansCreatorImages[] = creatorImageCatalog.creators;

const imagesByExactSlug = new Map(
  reviewedMyFansCreatorImages.map((record) => [record.slug, record] as const),
);

// Creator artwork is bound only by the case-sensitive profile slug recorded on
// both official MyFans routes. Display-name similarity is never used.
export function resolveMyFansCreatorImages(slug: string): MyFansCreatorImages | null {
  return imagesByExactSlug.get(slug) ?? null;
}
