import assert from "node:assert/strict";
import crypto from "node:crypto";
import fs from "node:fs/promises";
import { constants } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import sharp from "sharp";

const defaultRoot = fileURLToPath(new URL("../", import.meta.url));
const hash = (bytes) => crypto.createHash("sha256").update(bytes).digest("hex");
const json = async (file) => JSON.parse(await fs.readFile(file, "utf8"));
const roles = ["avatar", "cover"];
const statuses = new Set(["ACQUIRED_COMPLETE", "ACQUIRED_PARTIAL", "NO_CREATOR_IMAGES", "NOT_FOUND", "NEEDS_REVIEW"]);
const maxOriginalImageBytes = 100_000_000;

// This importer is entirely offline. The collector must use a permitted browser
// to observe the exact official profile and save the original image bytes.
export async function prepareImport({ root = defaultRoot, manifestPath, assetsDir, targetsPath }) {
  assert.ok(manifestPath && assetsDir, "MANIFEST_AND_ASSETS_REQUIRED");
  const targetFile = targetsPath ?? path.join(root, "docs/myfans-remaining-creator-image-targets-20261217.json");
  const targets = await json(targetFile);
  const allowed = new Set(targets.targets.map((entry) => entry.slug));
  const manifestBytes = await fs.readFile(manifestPath);
  const manifest = JSON.parse(manifestBytes);
  assert.equal(manifest.schemaVersion, "okazudb-myfans-creator-image-acquisition-v2");
  assert.match(manifest.id, /^myfans-creator-images-[a-z0-9-]+$/);
  assert.equal(manifest.approvalRef, targets.approvalRef);
  assert.ok(Array.isArray(manifest.records) && manifest.records.length > 0, "EMPTY_BATCH");
  assert.deepEqual(manifest.targetSlugs, manifest.records.map((record) => record.slug), "TARGET_RECORD_MISMATCH");
  assert.equal(new Set(manifest.targetSlugs).size, manifest.targetSlugs.length, "DUPLICATE_SLUG");
  const catalogPath = path.join(root, "data/myfans-creator-images.json");
  const originalCatalogBytes = await fs.readFile(catalogPath);
  const catalog = JSON.parse(originalCatalogBytes);
  assert.equal(new Set(catalog.creators.map((record) => record.slug)).size, catalog.creators.length, "DUPLICATE_CATALOG_SLUG");
  for (const creator of catalog.creators) {
    for (const role of roles) {
      const item = creator[role];
      if (!item) continue;
      const existingBytes = await fs.readFile(path.join(root, "public", item.src));
      assert.equal(hash(existingBytes), item.sha256, "EXISTING_ASSET_CHANGED");
    }
  }
  const copies = [];
  let addedCreators = 0;
  let recordedImages = 0;
  for (const record of manifest.records) {
    assert.ok(allowed.has(record.slug), "SLUG_OUTSIDE_TARGETS");
    assert.match(record.slug, /^[A-Za-z0-9_.-]+$/);
    assert.ok(statuses.has(record.status), "UNKNOWN_STATUS");
    assert.equal(record.profileUrl, `https://myfans.jp/${record.slug}`, "PROFILE_URL_MISMATCH");
    if (record.status === "NOT_FOUND") {
      assert.match(record.evidence?.pathname ?? "", /^\//, "OBSERVED_PROFILE_PATH_REQUIRED");
      assert.notEqual(record.evidence.pathname, `/${record.slug}`, "NOT_FOUND_PROFILE_STILL_PRESENT");
    } else {
      assert.equal(record.evidence?.pathname, `/${record.slug}`, "PROFILE_IDENTITY_MISMATCH");
    }
    assert.ok(Number.isFinite(Date.parse(record.evidence?.observedAt)), "OBSERVATION_TIME_REQUIRED");
    const acquired = roles.filter((role) => record[role]);
    const expected = record.status === "ACQUIRED_COMPLETE" ? 2 : record.status === "ACQUIRED_PARTIAL" ? 1 : 0;
    assert.equal(acquired.length, expected, "STATUS_ROLE_MISMATCH");
    if (!expected) {
      assert.ok(record.reason?.trim(), "MISSING_ROLE_REASON_REQUIRED");
      continue;
    }
    assert.equal(record.evidence.visibleHandle, `@${record.slug}`, "VISIBLE_HANDLE_MISMATCH");
    assert.ok(record.name?.trim(), "PROFILE_NAME_REQUIRED");
    let creator = catalog.creators.find((entry) => entry.slug === record.slug);
    if (!creator) {
      creator = { slug: record.slug, name: record.name, profileUrl: record.profileUrl, syncedPostUuids: [] };
      catalog.creators.push(creator);
      addedCreators += 1;
    }
    for (const role of acquired) {
      const item = record[role];
      assert.equal(item.role, role, "ROLE_MISMATCH");
      assert.equal(item.uniqueCandidateCount, 1, "AMBIGUOUS_IMAGE_ROLE");
      const source = new URL(item.sourceUrl);
      assert.equal(source.origin, "https://content.mfcdn.jp", "UNEXPECTED_IMAGE_ORIGIN");
      assert.equal(source.username + source.password + source.search + source.hash, "", "UNEXPECTED_IMAGE_URL_FIELDS");
      const prefix = role === "avatar"
        ? /^\/uploads\/(?:users\/images\/profile\/image|user\/avatar_image)\//
        : /^\/uploads\/(?:users\/images\/header\/image|user\/banner_image)\//;
      assert.match(source.pathname, prefix, "WRONG_IMAGE_ROLE_SOURCE");
      const ext = path.extname(item.fileName ?? "").toLowerCase();
      assert.ok([".jpg", ".jpeg", ".webp", ".png", ".gif"].includes(ext), "UNSUPPORTED_IMAGE_TYPE");
      assert.equal(item.fileName, `${record.slug}-${role}${ext}`, "UNSAFE_OR_WRONG_FILENAME");
      const sourceFile = path.join(assetsDir, item.fileName);
      assert.ok((await fs.lstat(sourceFile)).isFile(), "REGULAR_IMAGE_FILE_REQUIRED");
      const bytes = await fs.readFile(sourceFile);
      assert.ok(bytes.length > 0 && bytes.length <= maxOriginalImageBytes, "IMAGE_SIZE_OUT_OF_RANGE");
      assert.equal(bytes.length, item.bytes, "IMAGE_BYTE_COUNT_MISMATCH");
      assert.equal(hash(bytes), item.sha256, "IMAGE_HASH_MISMATCH");
      const decoder = sharp(bytes, { failOn: "error", limitInputPixels: 40_000_000 });
      const metadata = await decoder.metadata();
      assert.equal(metadata.format, ({ ".jpg": "jpeg", ".jpeg": "jpeg" })[ext] ?? ext.slice(1), "IMAGE_FORMAT_MISMATCH");
      assert.equal(metadata.width, item.width, "IMAGE_WIDTH_MISMATCH");
      assert.equal(metadata.height, item.height, "IMAGE_HEIGHT_MISMATCH");
      await decoder.raw().toBuffer();
      const src = `/images/myfans/creators/${item.fileName}`;
      const entry = { src, width: item.width, height: item.height, bytes: bytes.length, sha256: item.sha256 };
      if (creator[role]) assert.deepEqual(creator[role], entry, "EXISTING_CREATOR_IMAGE_CONFLICT");
      creator[role] = entry;
      const destination = path.join(root, "public", src);
      try {
        assert.equal(hash(await fs.readFile(destination)), item.sha256, "DESTINATION_CONFLICT");
      } catch (error) {
        if (error.code !== "ENOENT") throw error;
        copies.push({ sourceFile, destination, sha256: item.sha256 });
      }
      recordedImages += 1;
    }
  }
  const manifestRelativePath = `docs/${manifest.id}.json`;
  const manifestDestination = path.join(root, manifestRelativePath);
  try {
    assert.equal(hash(await fs.readFile(manifestDestination)), hash(manifestBytes), "MANIFEST_CONFLICT");
  } catch (error) { if (error.code !== "ENOENT") throw error; }
  catalog.sourceAcquisitionManifests ??= [];
  const reference = { path: manifestRelativePath, sha256: hash(manifestBytes), targetCount: manifest.records.length,
    acquiredCreatorCount: manifest.records.filter((record) => record.avatar || record.cover).length };
  const previous = catalog.sourceAcquisitionManifests.find((entry) => entry.path === reference.path);
  if (previous) assert.deepEqual(previous, reference, "MANIFEST_REFERENCE_CONFLICT");
  else catalog.sourceAcquisitionManifests.push(reference);
  return { catalogPath, originalCatalogHash: hash(originalCatalogBytes), catalog, copies, manifestBytes, manifestDestination,
    summary: { targetCreators: manifest.records.length, addedCreators, recordedImages, newImageFiles: copies.length,
      totalCreators: catalog.creators.length, totalImages: catalog.creators.reduce((sum, entry) => sum + roles.filter((role) => entry[role]).length, 0), manifestSha256: hash(manifestBytes) } };
}

export async function applyImport(plan) {
  assert.equal(hash(await fs.readFile(plan.catalogPath)), plan.originalCatalogHash, "CATALOG_CHANGED_SINCE_VALIDATION");
  for (const copy of plan.copies) assert.equal(hash(await fs.readFile(copy.sourceFile)), copy.sha256, "SOURCE_CHANGED_SINCE_VALIDATION");
  for (const copy of plan.copies) {
    await fs.mkdir(path.dirname(copy.destination), { recursive: true });
    await fs.copyFile(copy.sourceFile, copy.destination, constants.COPYFILE_EXCL);
  }
  await fs.writeFile(plan.manifestDestination, plan.manifestBytes, { flag: "wx" }).catch((error) => { if (error.code !== "EEXIST") throw error; });
  const temp = `${plan.catalogPath}.import-${process.pid}.tmp`;
  await fs.writeFile(temp, `${JSON.stringify(plan.catalog, null, 2)}\n`, { flag: "wx" });
  await fs.rename(temp, plan.catalogPath);
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const [manifestPath, assetsDir, mode] = process.argv.slice(2);
  assert.ok(!mode || mode === "--apply", "USAGE: node scripts/import-myfans-creator-images.mjs manifest.json assets-directory [--apply]");
  const plan = await prepareImport({ manifestPath, assetsDir });
  if (mode === "--apply") await applyImport(plan);
  console.log(JSON.stringify({ mode: mode === "--apply" ? "applied" : "dry-run", ...plan.summary }, null, 2));
}
