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

test("12 creators bind 24 approved local files by exact official profile slug", async () => {
  assert.equal(reviewedMyFansCreatorImages.length, 12);
  assert.equal(new Set(reviewedMyFansCreatorImages.map((record) => record.slug)).size, 12);
  const allPosts = new Set();
  const allSources = new Set();

  for (const record of reviewedMyFansCreatorImages) {
    assert.equal(new URL(record.profileUrl).pathname, `/${record.slug}`);
    assert.equal(new URL(record.affiliateCreatorUrl).pathname, `/affiliates/search/creators/${record.slug}`);
    assert.equal(resolveMyFansCreatorImages(record.slug), record);
    for (const postId of record.syncedPostUuids) allPosts.add(postId);

    for (const image of [record.avatar, record.cover]) {
      assert.ok(image.src.startsWith("/images/myfans/creators/"));
      assert.equal(allSources.has(image.src), false);
      allSources.add(image.src);
      const buffer = await fs.readFile(path.join(root, "public", image.src.slice(1)));
      assert.equal(buffer.length, image.bytes);
      assert.equal(crypto.createHash("sha256").update(buffer).digest("hex"), image.sha256);
      assert.deepEqual(imageDimensions(buffer), { width: image.width, height: image.height });
    }
  }

  assert.equal(allSources.size, 24);
  assert.equal(allPosts.size, 17);
  assert.deepEqual([...allPosts].sort(), reviewedMyFansThumbnails.map((record) => record.postId).sort());
  assert.equal(resolveMyFansCreatorImages("aoi_s"), null, "slug matching remains case-sensitive");
  assert.equal(resolveMyFansCreatorImages("unknown-creator"), null);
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
