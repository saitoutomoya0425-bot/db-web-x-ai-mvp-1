import { readFile } from "node:fs/promises";
import { createHash } from "node:crypto";
import { resolveMyFansThumbnail, reviewedMyFansThumbnails } from "../src/lib/myfans/reviewed-thumbnails.ts";

// Offline only. No downloads, transformations, DB writes, or publication.
for (const record of reviewedMyFansThumbnails) {
  const image = resolveMyFansThumbnail(record.postId, record.canonicalUrl);
  if (!image) throw new Error("MYFANS_THUMBNAIL_RECORD_INVALID");
  const bytes = await readFile(new URL(`../public${image.src}`, import.meta.url));
  if (createHash("sha256").update(bytes).digest("hex") !== record.sha256) {
    throw new Error("MYFANS_THUMBNAIL_HASH_MISMATCH");
  }
  if (bytes.toString("ascii", 0, 4) !== "RIFF" || bytes.toString("ascii", 8, 12) !== "WEBP") {
    throw new Error("MYFANS_THUMBNAIL_FORMAT_INVALID");
  }
}
console.log(JSON.stringify({ reviewedAssets: reviewedMyFansThumbnails.length, verifiedAssets: reviewedMyFansThumbnails.length, networkRequests: 0, dbWrites: 0 }));
