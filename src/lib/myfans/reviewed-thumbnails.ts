import { isCanonicalMyFansPostUrl } from "./publication.ts";

export type ReviewedMyFansThumbnail = {
  postId: string;
  canonicalUrl: string;
  sha256: string;
  width: number;
  height: number;
  approvalRef: string;
};

export type MyFansThumbnail = {
  src: string;
  width: number;
  height: number;
};

// Only exact, reviewed local assets belong here. There are no approved MyFans
// image assets yet; the text-only importer and public DB projection stay intact.
export const reviewedMyFansThumbnails: readonly ReviewedMyFansThumbnail[] = [];

export function resolveMyFansThumbnail(
  postId: string,
  canonicalUrl: string,
  records: readonly ReviewedMyFansThumbnail[] = reviewedMyFansThumbnails,
): MyFansThumbnail | null {
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(postId)
    || !isCanonicalMyFansPostUrl(canonicalUrl, postId)) return null;
  const matches = records.filter(record => record.postId === postId);
  if (matches.length !== 1) return null;
  const record = matches[0];
  if (record.canonicalUrl !== canonicalUrl
    || !/^[0-9a-f]{64}$/.test(record.sha256)
    || !record.approvalRef.trim()
    || !Number.isSafeInteger(record.width) || record.width < 1 || record.width > 8192
    || !Number.isSafeInteger(record.height) || record.height < 1 || record.height > 8192) return null;
  return {
    src: `/images/myfans/${postId}.${record.sha256}.webp`,
    width: record.width,
    height: record.height,
  };
}
