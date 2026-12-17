import test from "node:test";
import assert from "node:assert/strict";
import crypto from "node:crypto";
import fs from "node:fs/promises";
import path from "node:path";
import { register } from "node:module";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";

register(new URL("./support/thumbnail-tsx-loader.mjs", import.meta.url), import.meta.url);

const {
  resolveMyFansCreatorImages,
  reviewedMyFansCreatorImages,
} = await import("../src/lib/myfans/creator-images.ts");
const { creatorDirectoryPage } = await import("../src/lib/myfans/creator-directory.ts");
const { reviewedMyFansThumbnails } = await import("../src/lib/myfans/reviewed-thumbnails.ts");
const { CreatorCard } = await import("../src/components/creator-card.tsx");
const { CreatorProfileHero } = await import("../src/components/creator-profile-hero.tsx");

const root = path.resolve(new URL("..", import.meta.url).pathname);

function imageDimensions(buffer) {
  if (buffer.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) {
    return { width: buffer.readUInt32BE(16), height: buffer.readUInt32BE(20) };
  }
  if (buffer.subarray(0, 6).toString("ascii") === "GIF89a" || buffer.subarray(0, 6).toString("ascii") === "GIF87a") {
    return { width: buffer.readUInt16LE(6), height: buffer.readUInt16LE(8) };
  }
  if (buffer[0] === 0xff && buffer[1] === 0xd8) {
    let offset = 2;
    while (offset + 9 < buffer.length) {
      if (buffer[offset] !== 0xff) { offset += 1; continue; }
      const marker = buffer[offset + 1];
      if (marker === 0xd8 || marker === 0xd9) { offset += 2; continue; }
      const length = buffer.readUInt16BE(offset + 2);
      if ([0xc0, 0xc1, 0xc2, 0xc3, 0xc5, 0xc6, 0xc7, 0xc9, 0xca, 0xcb, 0xcd, 0xce, 0xcf].includes(marker)) {
        return { width: buffer.readUInt16BE(offset + 7), height: buffer.readUInt16BE(offset + 5) };
      }
      offset += 2 + length;
    }
  }
  if (buffer.subarray(0, 4).toString("ascii") === "RIFF" && buffer.subarray(8, 12).toString("ascii") === "WEBP") {
    const kind = buffer.subarray(12, 16).toString("ascii");
    const data = 20;
    if (kind === "VP8 ") return {
      width: buffer.readUInt16LE(data + 6) & 0x3fff,
      height: buffer.readUInt16LE(data + 8) & 0x3fff,
    };
    if (kind === "VP8L") return {
      width: 1 + buffer[data + 1] + ((buffer[data + 2] & 0x3f) << 8),
      height: 1 + (buffer[data + 2] >> 6) + (buffer[data + 3] << 2) + ((buffer[data + 4] & 0x0f) << 10),
    };
    if (kind === "VP8X") return {
      width: 1 + buffer[data + 4] + (buffer[data + 5] << 8) + (buffer[data + 6] << 16),
      height: 1 + buffer[data + 7] + (buffer[data + 8] << 8) + (buffer[data + 9] << 16),
    };
  }
  throw new Error("UNSUPPORTED_TEST_IMAGE");
}

function work(slug, name) {
  return { creatorProfileSlug: slug, creatorName: name };
}

test("144 creators bind 275 approved local files by exact official profile slug", async () => {
  assert.equal(reviewedMyFansCreatorImages.length, 144);
  assert.equal(new Set(reviewedMyFansCreatorImages.map((record) => record.slug)).size, 144);
  const allPosts = new Set();
  const allSources = new Set();

  for (const record of reviewedMyFansCreatorImages) {
    assert.equal(new URL(record.profileUrl).pathname, `/${record.slug}`);
    if (record.affiliateCreatorUrl) {
      assert.equal(new URL(record.affiliateCreatorUrl).pathname, `/affiliates/search/creators/${record.slug}`);
    }
    assert.equal(resolveMyFansCreatorImages(record.slug), record);
    for (const postId of record.syncedPostUuids) allPosts.add(postId);

    for (const image of [record.avatar, record.cover].filter(Boolean)) {
      assert.ok(image.src.startsWith("/images/myfans/creators/"));
      assert.equal(allSources.has(image.src), false);
      allSources.add(image.src);
      const buffer = await fs.readFile(path.join(root, "public", image.src.slice(1)));
      assert.equal(buffer.length, image.bytes);
      assert.equal(crypto.createHash("sha256").update(buffer).digest("hex"), image.sha256);
      assert.deepEqual(imageDimensions(buffer), { width: image.width, height: image.height });
    }
  }

  assert.equal(allSources.size, 275);
  assert.equal(allPosts.size, 17);
  assert.deepEqual([...allPosts].sort(), reviewedMyFansThumbnails.map((record) => record.postId).sort());
  assert.equal(resolveMyFansCreatorImages("aoi_s"), null, "slug matching remains case-sensitive");
  assert.equal(resolveMyFansCreatorImages("unknown-creator"), null);
});

test("2026-12-17 remaining acquisition records all 118 targets without substituting missing images", async () => {
  const manifestPaths = [1, 2, 3, 4, 5].map((number) =>
    path.join(root, `docs/myfans-creator-images-remaining-20261217-batch0${number}.json`),
  );
  const manifests = await Promise.all(manifestPaths.map(async (file) => JSON.parse(await fs.readFile(file, "utf8"))));
  const records = manifests.flatMap((manifest) => manifest.records);
  assert.equal(records.length, 118);
  assert.equal(new Set(records.map((record) => record.slug)).size, 118);
  assert.equal(records.filter((record) => record.status === "ACQUIRED_COMPLETE").length, 113);
  assert.equal(records.filter((record) => record.status === "ACQUIRED_PARTIAL").length, 2);
  assert.equal(records.filter((record) => record.status === "NO_CREATOR_IMAGES").length, 2);
  assert.equal(records.filter((record) => record.status === "NOT_FOUND").length, 1);
  assert.equal(records.filter((record) => record.status === "NEEDS_REVIEW").length, 0);

  for (const record of records) {
    const acquired = Boolean(record.avatar || record.cover);
    const mapped = resolveMyFansCreatorImages(record.slug);
    if (!acquired) {
      assert.equal(mapped, null, `${record.slug} retains the site fallback`);
      assert.ok(record.reason);
      continue;
    }
    assert.equal(record.evidence.pathname, `/${record.slug}`);
    assert.equal(record.evidence.visibleHandle, `@${record.slug}`);
    assert.ok(mapped, `${record.slug} has acquired creator artwork`);
    for (const role of ["avatar", "cover"]) {
      const image = record[role];
      if (!image) continue;
      const sourcePath = new URL(image.sourceUrl).pathname;
      const expected = role === "avatar"
        ? /^\/uploads\/(?:users\/images\/profile\/image|user\/avatar_image)\//
        : /^\/uploads\/(?:users\/images\/header\/image|user\/banner_image)\//;
      assert.match(sourcePath, expected);
      assert.equal(image.uniqueCandidateCount, 1);
      assert.equal(mapped?.[role]?.sha256, image.sha256);
    }
  }
});

test("2026-12-16 acquisition records exact profile identity, image role, and missing-role evidence", async () => {
  const manifestPath = path.join(root, "docs/myfans-creator-images-20-20261216.json");
  const manifestBytes = await fs.readFile(manifestPath);
  const manifest = JSON.parse(manifestBytes);
  assert.equal(manifest.schemaVersion, "okazudb-myfans-creator-image-acquisition-v1");
  assert.equal(manifest.targetSlugs.length, 20);
  assert.equal(new Set(manifest.targetSlugs).size, 20);
  assert.equal(manifest.records.length, 20);

  const complete = manifest.records.filter((record) => record.status === "ACQUIRED_COMPLETE");
  const partial = manifest.records.filter((record) => record.status === "ACQUIRED_PARTIAL");
  const none = manifest.records.filter((record) => record.status === "NO_CREATOR_IMAGES");
  assert.equal(complete.length, 6);
  assert.equal(partial.length, 11);
  assert.equal(none.length, 3);

  for (const record of manifest.records) {
    assert.equal(new URL(record.profileUrl).pathname, `/${record.slug}`);
    assert.equal(record.evidence.pathname, `/${record.slug}`);
    const mapped = resolveMyFansCreatorImages(record.slug);
    if (record.avatar || record.cover) {
      assert.ok(mapped, `${record.slug} has acquired creator artwork`);
    } else {
      assert.deepEqual(record.evidence.missingRoles, ["avatar", "cover"], `${record.slug} preserves the historical missing-image evidence`);
    }
    for (const role of ["avatar", "cover"]) {
      const image = record[role];
      if (!image) continue;
      assert.equal(image.role, role);
      assert.equal(image.repositoryPath, `public${image.src}`);
      assert.equal(mapped?.[role]?.sha256, image.sha256);
      const sourcePath = new URL(image.sourceUrl).pathname;
      if (role === "avatar") assert.ok(sourcePath.includes("/uploads/users/images/profile/image/"));
      if (role === "cover") assert.ok(
        sourcePath.includes("/uploads/user/banner_image/") || sourcePath.includes("/uploads/users/images/header/image/"),
      );
    }
  }
});
test("creator card and profile hero render the creator cover and avatar without using work thumbnails", () => {
  const record = reviewedMyFansCreatorImages[0];
  const creator = creatorDirectoryPage([work(record.slug, record.name)], 1, false).creators[0];
  const card = renderToStaticMarkup(createElement(CreatorCard, { creator }));
  const hero = renderToStaticMarkup(createElement(CreatorProfileHero, { creator }));

  for (const html of [card, hero]) {
    assert.ok(html.includes(record.avatar.src));
    assert.ok(html.includes(record.cover.src));
    assert.doesNotMatch(html, /\/images\/myfans\/[0-9a-f]{8}-[0-9a-f-]{27}/);
  }
  assert.ok(card.includes(`data-creator-slug="${record.slug}"`));
  assert.ok(hero.includes(`${record.name}のカバー画像`));
  assert.ok(hero.includes(`${record.name}のプロフィール画像`));
});

test("a creator with only a cover keeps the avatar fallback on cards and profiles", () => {
  const record = resolveMyFansCreatorImages("_sena");
  assert.ok(record?.cover);
  assert.equal(record.avatar, undefined);
  const creator = creatorDirectoryPage([work(record.slug, record.name)], 1, false).creators[0];
  const card = renderToStaticMarkup(createElement(CreatorCard, { creator }));
  const hero = renderToStaticMarkup(createElement(CreatorProfileHero, { creator }));
  for (const html of [card, hero]) {
    assert.ok(html.includes(record.cover.src));
    assert.match(html, /data-creator-avatar="fallback"/);
    assert.doesNotMatch(html, /\/images\/myfans\/[0-9a-f]{8}-[0-9a-f-]{27}/);
  }
});

test("unregistered creators retain the initials and gradient fallback", () => {
  const creator = creatorDirectoryPage([work("not-registered", "未登録クリエイター")], 1, false).creators[0];
  assert.equal(creator.images, null);
  const card = renderToStaticMarkup(createElement(CreatorCard, { creator }));
  const hero = renderToStaticMarkup(createElement(CreatorProfileHero, { creator }));
  assert.match(card, /data-creator-cover="fallback"/);
  assert.match(card, /data-creator-avatar="fallback"/);
  assert.match(hero, /data-creator-cover="fallback"/);
  assert.match(hero, /data-creator-avatar="fallback"/);
  assert.ok(card.includes("未"));
  assert.doesNotMatch(card, /<img/);
  assert.doesNotMatch(hero, /<img/);
});
