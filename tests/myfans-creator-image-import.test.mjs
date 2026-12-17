import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import crypto from "node:crypto";
import { fileURLToPath } from "node:url";
import { prepareImport, applyImport } from "../scripts/import-myfans-creator-images.mjs";

const repo = fileURLToPath(new URL("../", import.meta.url));
const digest = (bytes) => crypto.createHash("sha256").update(bytes).digest("hex");
const writeJson = (file, value) => fs.writeFile(file, `${JSON.stringify(value, null, 2)}\n`);

async function fixture(t) {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), "myfans-image-import-"));
  t.after(() => fs.rm(root, { recursive: true, force: true }));
  for (const dir of ["data", "docs", "assets", "public/images/myfans/creators"]) await fs.mkdir(path.join(root, dir), { recursive: true });
  const registry = JSON.parse(await fs.readFile(path.join(repo, "data/myfans-creator-images.json"), "utf8"));
  const original = registry.creators.find((entry) => entry.slug === "__rose001").avatar;
  const bytes = await fs.readFile(path.join(repo, "public", original.src));
  const baseline = { slug: "baseline", name: "Baseline", profileUrl: "https://myfans.jp/baseline", syncedPostUuids: [], avatar: { ...original, src: "/images/myfans/creators/baseline-avatar.webp" } };
  const catalog = { schemaVersion: registry.schemaVersion, creators: [baseline] };
  const catalogPath = path.join(root, "data/myfans-creator-images.json");
  await writeJson(catalogPath, catalog);
  await fs.writeFile(path.join(root, "public", baseline.avatar.src), bytes);
  await fs.writeFile(path.join(root, "assets/new_creator-avatar.webp"), bytes);
  const targetsPath = path.join(root, "docs/targets.json");
  await writeJson(targetsPath, { approvalRef: "fixture-approval", targets: [{ slug: "new_creator" }] });
  const manifest = { schemaVersion: "okazudb-myfans-creator-image-acquisition-v2", id: "myfans-creator-images-fixture", approvalRef: "fixture-approval", targetSlugs: ["new_creator"], records: [{
    slug: "new_creator", name: "New Creator", profileUrl: "https://myfans.jp/new_creator", status: "ACQUIRED_PARTIAL",
    evidence: { pathname: "/new_creator", visibleHandle: "@new_creator", observedAt: "2026-12-17T13:00:00Z" },
    avatar: { role: "avatar", sourceUrl: "https://content.mfcdn.jp/uploads/users/images/profile/image/fixture/original.webp", uniqueCandidateCount: 1,
      fileName: "new_creator-avatar.webp", width: original.width, height: original.height, bytes: bytes.length, sha256: digest(bytes) }
  }] };
  const manifestPath = path.join(root, "batch.json");
  await writeJson(manifestPath, manifest);
  return { root, manifest, manifestPath, targetsPath, catalog, catalogPath, bytes,
    options: { root, manifestPath, assetsDir: path.join(root, "assets"), targetsPath } };
}

test("dry-run validates originals without writing; apply preserves baseline and supports an identical rerun", async (t) => {
  const f = await fixture(t);
  const before = await fs.readFile(f.catalogPath);
  const plan = await prepareImport(f.options);
  assert.equal(plan.summary.addedCreators, 1);
  assert.equal(plan.summary.newImageFiles, 1);
  assert.deepEqual(await fs.readFile(f.catalogPath), before);
  const target = path.join(f.root, "public/images/myfans/creators/new_creator-avatar.webp");
  await assert.rejects(fs.access(target));
  await applyImport(plan);
  assert.deepEqual(await fs.readFile(target), f.bytes);
  const after = JSON.parse(await fs.readFile(f.catalogPath, "utf8"));
  assert.deepEqual(after.creators[0], f.catalog.creators[0]);
  assert.equal(after.sourceAcquisitionManifests.length, 1);
  const rerun = await prepareImport(f.options);
  assert.equal(rerun.summary.newImageFiles, 0);
  assert.equal(rerun.summary.addedCreators, 0);
  await applyImport(rerun);
  assert.deepEqual(JSON.parse(await fs.readFile(f.catalogPath, "utf8")), after);
});

for (const [name, mutate, error] of [
  ["wrong official handle", (m) => { m.records[0].evidence.visibleHandle = "@someone_else"; }, /VISIBLE_HANDLE_MISMATCH/],
  ["work thumbnail used as avatar", (m) => { m.records[0].avatar.sourceUrl = "https://content.mfcdn.jp/uploads/post/thumbnail_image/x/test.webp"; }, /WRONG_IMAGE_ROLE_SOURCE/],
  ["ambiguous role", (m) => { m.records[0].avatar.uniqueCandidateCount = 2; }, /AMBIGUOUS_IMAGE_ROLE/],
  ["wrong SHA-256", (m) => { m.records[0].avatar.sha256 = "0".repeat(64); }, /IMAGE_HASH_MISMATCH/],
  ["wrong dimensions", (m) => { m.records[0].avatar.width += 1; }, /IMAGE_WIDTH_MISMATCH/],
  ["path traversal", (m) => { m.records[0].avatar.fileName = "../outside.webp"; }, /UNSAFE_OR_WRONG_FILENAME/],
  ["duplicate creator", (m) => { m.records.push(structuredClone(m.records[0])); m.targetSlugs.push("new_creator"); }, /DUPLICATE_SLUG/],
  ["missing-role status with an image", (m) => { m.records[0].status = "NO_CREATOR_IMAGES"; }, /STATUS_ROLE_MISMATCH/],
]) {
  test(`rejects ${name} before any public write`, async (t) => {
    const f = await fixture(t);
    const before = await fs.readFile(f.catalogPath);
    mutate(f.manifest);
    await writeJson(f.manifestPath, f.manifest);
    await assert.rejects(prepareImport(f.options), error);
    assert.deepEqual(await fs.readFile(f.catalogPath), before);
    assert.deepEqual(await fs.readdir(path.join(f.root, "public/images/myfans/creators")), ["baseline-avatar.webp"]);
  });
}

test("rejects an overwrite of an existing creator image", async (t) => {
  const f = await fixture(t);
  f.catalog.creators[0].slug = "new_creator";
  await writeJson(f.catalogPath, f.catalog);
  await assert.rejects(prepareImport(f.options), /EXISTING_CREATOR_IMAGE_CONFLICT/);
});

test("records an observed missing profile without importing an image", async (t) => {
  const f = await fixture(t);
  const record = f.manifest.records[0];
  record.status = "NOT_FOUND";
  record.reason = "PROFILE_PATHNAME_MISMATCH:/";
  record.evidence.pathname = "/";
  delete record.avatar;
  await writeJson(f.manifestPath, f.manifest);
  const plan = await prepareImport(f.options);
  assert.equal(plan.summary.addedCreators, 0);
  assert.equal(plan.summary.recordedImages, 0);
  assert.equal(plan.summary.newImageFiles, 0);
});

test("detects source and catalog changes between validation and apply", async (t) => {
  const f = await fixture(t);
  const plan = await prepareImport(f.options);
  await fs.appendFile(path.join(f.root, "assets/new_creator-avatar.webp"), "changed");
  await assert.rejects(applyImport(plan), /SOURCE_CHANGED_SINCE_VALIDATION/);
  await fs.writeFile(path.join(f.root, "assets/new_creator-avatar.webp"), f.bytes);
  await fs.appendFile(f.catalogPath, " ");
  await assert.rejects(applyImport(plan), /CATALOG_CHANGED_SINCE_VALIDATION/);
});
