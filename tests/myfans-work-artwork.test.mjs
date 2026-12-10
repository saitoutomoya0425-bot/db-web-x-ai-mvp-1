import test from "node:test";
import assert from "node:assert/strict";
import { register } from "node:module";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { resolveMyFansThumbnail, reviewedMyFansThumbnails } from "../src/lib/myfans/reviewed-thumbnails.ts";

register(new URL("./support/thumbnail-tsx-loader.mjs", import.meta.url), import.meta.url);
const { MyFansWorkArtwork } = await import("../src/components/myfans-work-artwork.tsx");
const postId = "123e4567-e89b-12d3-a456-426614174000";
const canonicalUrl = `https://myfans.jp/posts/${postId}`;
const record = { postId, canonicalUrl, sha256: "a".repeat(64), width: 800, height: 600, approvalRef: "synthetic-test-only" };
const render = thumbnail => renderToStaticMarkup(createElement(MyFansWorkArtwork, { thumbnail, title: "表示テスト" }));

test("all 17 supplied thumbnails render with their exact local asset and dimensions", () => {
  assert.equal(reviewedMyFansThumbnails.length, 17);
  assert.equal(new Set(reviewedMyFansThumbnails.map(record => record.postId)).size, 17);
  for (const record of reviewedMyFansThumbnails) {
    const thumbnail = resolveMyFansThumbnail(record.postId, record.canonicalUrl);
    assert.ok(thumbnail);
    const html = render(thumbnail);
    assert.ok(html.includes(`src="/images/myfans/${record.postId}.${record.sha256}.webp"`));
    assert.match(html, /width="756" height="756"/);
    assert.doesNotMatch(html, /画像未掲載|content\.mfcdn\.jp/);
  }
});

test("an unregistered work has no invented images or requests", () => {
  const image = resolveMyFansThumbnail(postId, canonicalUrl);
  assert.equal(image, null);
  const html = render(image);
  assert.match(html, /画像未掲載/);
  assert.doesNotMatch(html, /<img|src=|preload/);
});

test("one reviewed identity produces a same-origin content-addressed asset", () => {
  const image = resolveMyFansThumbnail(postId, canonicalUrl, [record]);
  assert.deepEqual(image, { src: `/images/myfans/${postId}.${record.sha256}.webp`, width: 800, height: 600 });
  const html = render(image);
  assert.match(html, /<img/);
  assert.ok(html.includes(`src="${image.src}"`));
  assert.match(html, /width="800" height="600"/);
  assert.match(html, /loading="lazy"/);
  assert.match(html, /object-contain/);
  assert.doesNotMatch(html, /object-cover|https:\/\/|_next\/image/);
});

test("other work, missing approval, duplicate records and invalid dimensions cannot resolve", () => {
  for (const records of [
    [record, record],
    [{ ...record, postId: "00000000-0000-4000-8000-000000000000" }],
    [{ ...record, canonicalUrl: canonicalUrl + "?different=1" }],
    [{ ...record, sha256: "../wrong" }],
    [{ ...record, approvalRef: " " }],
    [{ ...record, width: 0 }],
    [{ ...record, height: 1.5 }],
    [{ ...record, width: 100000 }],
  ]) assert.equal(resolveMyFansThumbnail(postId, canonicalUrl, records), null);
  assert.equal(resolveMyFansThumbnail("../outside", canonicalUrl, [record]), null);
  assert.equal(resolveMyFansThumbnail(postId, "https://other.example/post", [record]), null);
});

test("detail uses the same asset without lazy-loading the lead image", () => {
  const html = renderToStaticMarkup(createElement(MyFansWorkArtwork, { thumbnail: resolveMyFansThumbnail(postId, canonicalUrl, [record]), title: "表示テスト", detail: true }));
  assert.match(html, /loading="eager"/);
  assert.match(html, /alt="表示テストのサムネイル"/);
  assert.doesNotMatch(html, /min-h-\[420px\]/);
});
