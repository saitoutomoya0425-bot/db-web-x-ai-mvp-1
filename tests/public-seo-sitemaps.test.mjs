import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import vm from "node:vm";
import { test } from "node:test";
import ts from "typescript";
import * as jsx from "react/jsx-runtime";

async function load(file, stubs = {}) {
  const source = await readFile(new URL(`../${file}`, import.meta.url), "utf8");
  const code = ts.transpileModule(source, { compilerOptions: {
    module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX,
  } }).outputText;
  const context = vm.createContext({ Response, process: { env: { NEXT_PUBLIC_SITE_URL: "https://example.test/" } }, console: { error() {} } });
  const loadedModule = new vm.SourceTextModule(code, { context });
  await loadedModule.link(name => {
    assert.ok(Object.hasOwn(stubs, name), `Unexpected dependency: ${name}`);
    return new vm.SyntheticModule(Object.keys(stubs[name]), function () {
      for (const [key, value] of Object.entries(stubs[name])) this.setExport(key, value);
    }, { context });
  });
  await loadedModule.evaluate();
  return loadedModule.namespace;
}

function client(rows, { cap = 1000, failAt = -1 } = {}) {
  const calls = [];
  return { calls, from(table) {
    const call = { table, eq: [], order: [], gt: [] }; calls.push(call);
    const index = calls.length;
    const query = {
      select(...args) { call.select = args; return this; },
      eq(...args) { call.eq.push(args); return this; },
      order(...args) { call.order.push(args); return this; },
      gt(...args) { call.gt.push(args); return this; },
      limit(value) { call.limit = value; return this; },
      range(start, end) { call.range = [start, end]; return this; },
      then(resolve, reject) {
        let data = rows.filter(row => call.eq.every(([key, value]) => row[key] === value)
          && call.gt.every(([key, value]) => row[key] > value));
        data.sort((a, b) => { for (const [key] of call.order) { if (a[key] !== b[key]) return a[key] < b[key] ? -1 : 1; } return 0; });
        const start = call.range?.[0] ?? 0;
        data = data.slice(start, start + Math.min(call.range ? call.range[1] - start + 1 : call.limit ?? cap, cap));
        return Promise.resolve(index === failAt ? { data: null, error: { message: "private database error" } } : { data, error: null }).then(resolve, reject);
      },
    };
    return query;
  } };
}

const directory = await load("src/lib/myfans/creator-directory.ts", {
  "./creator-images.ts": { resolveMyFansCreatorImages: () => null },
});
async function queries(db, enabled = true) {
  return load("src/lib/queries/public-sitemaps.ts", {
    "server-only": {},
    "@/lib/supabase/server": { createClient: async () => db },
    "@/lib/supabase/admin": { createAdminClient: () => db },
    "@/lib/myfans/public-feature": { isMyFansPublicEnabled: () => enabled },
    "@/lib/myfans/creator-directory": { creatorHref: directory.creatorHref, isCreatorSlug: directory.isCreatorSlug },
  });
}
const row = index => ({ id: String(index).padStart(8, "0"), is_published: true,
  actress_name: "Shared actress", maker_name: "Maker & one", series_name: null, genre: "Genre",
  video_tags: [{ tags: { name: `Tag ${index}` } }] });

test("entity sitemap reaches later API batches, deduplicates names, and excludes unpublished rows", async () => {
  const rows = Array.from({ length: 1003 }, (_, i) => row(i));
  rows.push({ ...row(1004), is_published: false, actress_name: "Hidden actress" });
  const db = client(rows);
  const paths = await (await queries(db)).getPublicEntitySitemapPaths();
  assert.equal(paths.length, 1006);
  assert.equal(new Set(paths).size, paths.length);
  assert.ok(paths.includes("/tag/Tag%201002"));
  assert.ok(paths.includes("/maker/Maker%20%26%20one"));
  assert.equal(paths.some(path => path.includes("Hidden")), false);
  assert.equal(db.calls.length, 3);
  assert.ok(db.calls.every(call => call.table === "videos" && call.eq.some(([k, v]) => k === "is_published" && v === true)));
  assert.ok(db.calls.every(call => call.limit === 1000));
  assert.match(db.calls[0].select[0], /video_tags\(tags\(name\)\)/);
});

test("a lower server row cap cannot silently truncate an entity sitemap", async () => {
  const db = client(Array.from({ length: 25 }, (_, i) => row(i)), { cap: 7 });
  const paths = await (await queries(db)).getPublicEntitySitemapPaths();
  assert.ok(paths.includes("/tag/Tag%2024"));
  assert.equal(paths.length, 28);
  assert.equal(db.calls.length, 5);
});

test("a later entity query failure rejects the whole result instead of publishing a partial sitemap", async () => {
  const db = client([row(1), row(2)], { cap: 1, failAt: 2 });
  await assert.rejects((await queries(db)).getPublicEntitySitemapPaths(), /PUBLIC_ENTITY_SITEMAP_QUERY_FAILED/);
});

test("entity scanning stops at its budget and refuses incomplete output", async () => {
  const db = client(Array.from({ length: 51 }, (_, i) => row(i)), { cap: 1 });
  await assert.rejects((await queries(db)).getPublicEntitySitemapPaths(), /SCAN_BUDGET_EXCEEDED/);
  assert.equal(db.calls.length, 50);
});

test("creator sitemap includes every creator once even when one has more than 1,000 works", async () => {
  const rows = Array.from({ length: 1500 }, () => ({ creator_profile_slug: "creator-000" }));
  rows.push(...Array.from({ length: 146 }, (_, i) => ({ creator_profile_slug: `creator-${String(i + 1).padStart(3, "0")}` })));
  const db = client(rows);
  const paths = await (await queries(db)).getPublicCreatorSitemapPaths();
  assert.equal(paths.length, 149);
  assert.equal(new Set(paths).size, 149);
  assert.ok(paths.includes("/creators") && paths.includes("/creators/works"));
  assert.ok(paths.includes("/creators/myfans/creator-146"));
  assert.equal(db.calls.length, 3);
  assert.ok(db.calls.every(call => call.table === "myfans_approved_publication_projection"));
});

test("disabled creator sitemap performs no database access", async () => {
  const db = client([]);
  assert.equal((await (await queries(db, false)).getPublicCreatorSitemapPaths()).length, 0);
  assert.equal(db.calls.length, 0);
});

test("invalid or unavailable approved creator data cannot leak into a sitemap", async () => {
  await assert.rejects((await queries(client([{ creator_profile_slug: "../private" }]))).getPublicCreatorSitemapPaths(), /ROW_INVALID/);
  await assert.rejects((await queries(client([], { failAt: 1 }))).getPublicCreatorSitemapPaths(), /QUERY_FAILED/);
});

const responses = await load("src/lib/public-catalog/sitemap-response.ts");
test("sitemap responses escape XML, normalize the origin and omit unverified lastmod dates", async () => {
  const response = responses.publicSitemapResponse(["/maker/A&B", "/creators"]);
  const body = await response.text();
  assert.equal(response.status, 200);
  assert.match(body, /https:\/\/example.test\/maker\/A&amp;B/);
  assert.doesNotMatch(body, /lastmod|example.test\/\//);
  assert.match(response.headers.get("content-type"), /application\/xml/);
});

for (const name of ["entities", "creators"]) {
  test(`${name} route returns uncached 503 on failure, never a successful empty sitemap`, async () => {
    const queryName = name === "entities" ? "getPublicEntitySitemapPaths" : "getPublicCreatorSitemapPaths";
    const route = await load(`src/app/sitemaps/${name}.xml/route.ts`, {
      "@/lib/queries/public-sitemaps": { [queryName]: async () => { throw new Error("private database error"); } },
      "@/lib/myfans/public-feature": { isMyFansPublicEnabled: () => true },
      "@/lib/public-catalog/sitemap-response": responses,
    });
    const response = await route.GET();
    assert.equal(response.status, 503);
    assert.equal(response.headers.get("cache-control"), "no-store");
    assert.equal(response.headers.get("retry-after"), "300");
    assert.doesNotMatch(await response.text(), /private|urlset/);
  });
}

test("disabled creator route is 404 without querying", async () => {
  const route = await load("src/app/sitemaps/creators.xml/route.ts", {
    "@/lib/queries/public-sitemaps": { getPublicCreatorSitemapPaths: async () => assert.fail("disabled query") },
    "@/lib/myfans/public-feature": { isMyFansPublicEnabled: () => false },
    "@/lib/public-catalog/sitemap-response": responses,
  });
  assert.equal((await route.GET()).status, 404);
});

test("sitemap index includes creators only when public MyFans is enabled, preserving work chunks", async () => {
  const { createPublicSitemapPlan } = await load("src/lib/public-catalog/sitemap-plan.ts");
  const plan = createPublicSitemapPlan({ site: "https://example.test/", fanzaCount: 5293, myFansCount: 1196, myFansEnabled: true });
  assert.equal(plan.fanzaPages, 6); assert.equal(plan.myFansPages, 2);
  assert.equal(plan.entries.length, 10);
  assert.ok(plan.entries.includes("https://example.test/sitemaps/creators.xml"));
  const disabled = createPublicSitemapPlan({ site: "https://example.test", fanzaCount: 1, myFansCount: 1196, myFansEnabled: false });
  assert.equal(disabled.myFansPages, 0);
  assert.equal(disabled.entries.length, 2);
});

test("static sitemap URLs omit fake timestamps while works keep actual updated_at", async () => {
  const db = client([{ id: "1", is_published: true, product_code: "SYNTHETIC-1", updated_at: "2026-01-02T03:04:05Z" }]);
  const route = await load("src/app/sitemaps/[page]/route.ts", {
    "@/lib/supabase/server": { createClient: async () => db },
    "@/lib/public-catalog/sitemap-plan": { FANZA_SITEMAP_PAGE_SIZE: 1000 },
  });
  const body = await (await route.GET(new Request("https://example.test/sitemaps/0.xml"), { params: Promise.resolve({ page: "0.xml" }) })).text();
  assert.equal((body.match(/<lastmod>/g) ?? []).length, 1);
  assert.match(body, /<lastmod>2026-01-02T03:04:05Z<\/lastmod>/);
});

test("MyFans metadata reflects public information and keeps the same canonical URL", async () => {
  const route = await load("src/app/work/myfans/[post_id]/page.tsx", {
    "react/jsx-runtime": jsx,
    "next/navigation": { notFound: () => { throw new Error("NOT_FOUND"); } },
    "@/components/myfans-public-work-detail": { MyFansPublicWorkDetail: () => null },
    "@/lib/myfans/public-feature": { isMyFansPublicEnabled: () => true },
    "@/lib/queries/myfans-public": { getMyFansPublicWorkById: async () => ({ creatorName: "Synthetic Creator", title: "Synthetic title", detailHref: "/work/myfans/synthetic" }) },
  });
  const metadata = await route.generateMetadata({ params: Promise.resolve({ post_id: "synthetic" }) });
  assert.doesNotMatch(metadata.description, /画像は掲載せず/);
  assert.match(metadata.description, /公式作品ページへのリンク/);
  assert.equal(metadata.alternates.canonical, "/work/myfans/synthetic");
  assert.equal(metadata.openGraph.description, metadata.description);
});
