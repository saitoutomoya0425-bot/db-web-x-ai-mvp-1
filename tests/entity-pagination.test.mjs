import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import vm from "node:vm";
import { test } from "node:test";
import ts from "typescript";
import * as jsx from "react/jsx-runtime";

async function moduleAt(file, stubs = {}, globals = {}) {
  const source = await readFile(new URL(`../${file}`, import.meta.url), "utf8");
  const code = ts.transpileModule(source, { compilerOptions: {
    module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX,
  } }).outputText;
  const context = vm.createContext({ console: { error() {} }, URLSearchParams, process: { env: {} }, ...globals });
  const loaded = new vm.SourceTextModule(code, { context, identifier: file });
  await loaded.link(specifier => {
    assert.ok(Object.hasOwn(stubs, specifier), `Unexpected dependency: ${specifier}`);
    const values = stubs[specifier];
    return new vm.SyntheticModule(Object.keys(values), function () {
      for (const [key, value] of Object.entries(values)) this.setExport(key, value);
    }, { context });
  });
  await loaded.evaluate();
  return loaded.namespace;
}
const navigation = await moduleAt("src/lib/queries/entity-page-navigation.ts");
const missing = new Error("NOT_FOUND");
const Results = () => null;
const Grid = () => null;
const Link = () => null;
const notFound = () => { throw missing; };
function nodes(tree) {
  if (Array.isArray(tree)) return tree.flatMap(nodes);
  if (!tree || typeof tree !== "object") return [];
  return [tree, ...nodes(tree.props?.children)];
}
const findResults = tree => nodes(tree).find(node => node.type === Results).props;
const plain = value => JSON.parse(JSON.stringify(value));

test("page input is bounded and rejects duplicate, zero, fractional, signed and huge values", () => {
  assert.equal(navigation.parseEntityPage(undefined), 1);
  assert.equal(navigation.parseEntityPage("2"), 2);
  assert.equal(navigation.parseEntityPage("10000"), 10000);
  for (const invalid of [[], ["2"], "", "0", "-1", "+2", "1.5", "1e2", "01", "10001", "Infinity", "9".repeat(100)]) {
    assert.equal(navigation.parseEntityPage(invalid), null);
  }
});

test("links use page-specific local URLs and preserve encoded actress filters", () => {
  assert.equal(navigation.entityPageHref("/genre/one", 1), "/genre/one");
  const url = new URL(navigation.entityPageHref("/actress/name", 2, { query: "one & /two", sort: "release" }), "https://example.test");
  assert.equal(url.pathname, "/actress/name");
  assert.deepEqual(Object.fromEntries(url.searchParams), { q: "one & /two", sort: "release", page: "2" });
});

async function entity(lookup) {
  return moduleAt("src/components/entity-work-page.tsx", {
    "react/jsx-runtime": jsx,
    "next/navigation": { notFound },
    "@/components/breadcrumbs": { Breadcrumbs: () => null },
    "@/components/entity-work-results": { EntityWorkResults: Results },
    "@/lib/queries/catalog": { getCatalogWorks: lookup },
    "@/lib/queries/discovery": { getTagWorks: (name, limit, offset) => lookup({ tag: name, limit, offset }) },
    "@/lib/queries/entity-page-navigation": navigation,
  });
}

for (const type of ["genre", "maker", "series", "tag"]) {
  test(`${type} reaches every row beyond 96 with no overlap and stops at the final page`, async () => {
    const fixture = Array.from({ length: 193 }, (_, index) => ({ id: index + 1 }));
    const calls = [];
    const { EntityWorkPage, entityWorkMetadata } = await entity(async options => {
      calls.push(options);
      return fixture.slice(options.offset, options.offset + options.limit);
    });
    const all = [];
    for (const page of [1, 2, 3]) {
      const props = findResults(await EntityWorkPage({ type, rawName: "sample", input: { page: String(page) } }));
      all.push(...props.works);
      assert.equal(props.hasNext, page < 3);
      assert.equal(props.page, page);
      const metadata = entityWorkMetadata(type, "sample", { page: String(page) });
      assert.equal(metadata.alternates.canonical, `/${type}/sample${page > 1 ? `?page=${page}` : ""}`);
    }
    assert.deepEqual(all, fixture);
    assert.deepEqual(calls.map(call => call.offset), [0, 96, 192]);
    assert.ok(calls.every(call => call[type] === "sample" && call.limit === 97));
    await assert.rejects(EntityWorkPage({ type, rawName: "sample", input: { page: "4" } }), error => error === missing);
  });
}

test("invalid entity page is rejected before any database query", async () => {
  let calls = 0;
  const { EntityWorkPage } = await entity(async () => { calls++; return []; });
  await assert.rejects(EntityWorkPage({ type: "genre", rawName: "sample", input: { page: "10001" } }), error => error === missing);
  assert.equal(calls, 0);
});

test("query failure is retryable while an empty entity is not found", async () => {
  const failed = await entity(async () => { throw new Error("private details"); });
  assert.equal(findResults(await failed.EntityWorkPage({ type: "maker", rawName: "sample", input: { page: "2" } })).works, null);
  const empty = await entity(async () => []);
  await assert.rejects(empty.EntityWorkPage({ type: "maker", rawName: "sample", input: {} }), error => error === missing);
});

const resultsModule = await moduleAt("src/components/entity-work-results.tsx", {
  "react/jsx-runtime": jsx, "next/link": { default: Link },
  "@/components/work-grid": { WorkGrid: Grid },
  "@/lib/queries/entity-page-navigation": navigation,
});

test("result UI renders real previous/next links, hides next at the end and distinguishes empty from error", () => {
  const props = { works: [{ id: 1 }], path: "/actress/name", page: 2, hasNext: true, query: "filter", sort: "maker" };
  const tree = resultsModule.EntityWorkResults(props);
  assert.ok(nodes(tree).some(node => node.type === Grid));
  const links = nodes(tree).filter(node => node.type === Link);
  assert.deepEqual(links.map(node => node.props.rel), ["prev", "next"]);
  assert.equal(links[0].props.href, "/actress/name?q=filter&sort=maker");
  assert.equal(links[1].props.href, "/actress/name?q=filter&sort=maker&page=3");
  assert.equal(nodes(resultsModule.EntityWorkResults({ ...props, hasNext: false })).some(node => node.props?.rel === "next"), false);
  const empty = nodes(resultsModule.EntityWorkResults({ ...props, works: [], page: 1, hasNext: false }));
  assert.equal(empty.some(node => node.props?.role === "alert"), false);
  const failed = nodes(resultsModule.EntityWorkResults({ ...props, works: null }));
  assert.ok(failed.some(node => node.props?.role === "alert"));
  assert.equal(failed.find(node => node.type === "a").props.href, "/actress/name?q=filter&sort=maker&page=2");
});

async function actress(lookup) {
  return moduleAt("src/app/actress/[name]/page.tsx", {
    "react/jsx-runtime": jsx, "next/image": { default: () => null }, "next/link": { default: Link },
    "next/navigation": { notFound },
    "lucide-react": Object.fromEntries(["Building2", "Film", "Search", "UserRound", "UsersRound"].map(name => [name, () => null])),
    "@/components/recently-viewed": { RecentlyViewedCarousel: () => null },
    "@/components/entity-work-results": { EntityWorkResults: Results },
    "@/lib/queries/entity-page-navigation": navigation,
    "@/lib/queries/actress-page": { getActressPageData: lookup },
  });
}
const actressData = works => ({ works, total: 193, workCount: 193, makerCount: 1, profileUrl: null, sameMakerActresses: [], relatedActresses: [] });
const actressProps = input => ({ params: Promise.resolve({ name: "sample" }), searchParams: Promise.resolve(input) });

test("actress page 2 passes page and filters to the existing RPC adapter and form resets to page 1", async () => {
  const mod = await actress(async (name, options) => {
    assert.equal(name, "sample");
    assert.deepEqual(plain(options), { query: "filter", sort: "release", page: 2, pageSize: 96 });
    return actressData([{ id: 97 }]);
  });
  const tree = await mod.default(actressProps({ page: "2", q: "filter", sort: "release" }));
  const result = findResults(tree);
  assert.equal(result.page, 2);
  assert.equal(result.hasNext, true);
  assert.equal(result.query, "filter");
  assert.equal(nodes(tree).find(node => node.type === "form").props.action, "/actress/sample");
  assert.equal(nodes(tree).some(node => node.type === "input" && node.props.name === "page"), false);
});

test("actress metadata has page-specific canonical and noindexes filtered variants only", async () => {
  const mod = await actress(async () => actressData([]));
  const normal = await mod.generateMetadata(actressProps({ page: "2" }));
  assert.equal(normal.alternates.canonical, "/actress/sample?page=2");
  assert.equal(normal.robots.index, true);
  for (const filter of [{ q: "filter" }, { sort: "release" }, { sort: "maker" }]) {
    const metadata = await mod.generateMetadata(actressProps({ page: "2", ...filter }));
    assert.equal(metadata.robots.index, false);
    assert.equal(metadata.robots.follow, true);
    assert.ok(metadata.alternates.canonical.includes("page=2"));
  }
});

test("actress normal filtered zero, out-of-range page and outage remain distinct", async () => {
  const zero = await actress(async () => ({ ...actressData([]), total: 0 }));
  assert.deepEqual(findResults(await zero.default(actressProps({ q: "no-match" }))).works, []);
  await assert.rejects(zero.default(actressProps({ q: "no-match", page: "2" })), error => error === missing);
  const failed = await actress(async () => { throw new Error("private details"); });
  const errorResult = findResults(await failed.default(actressProps({ page: "2", q: "filter", sort: "maker" })));
  assert.equal(errorResult.works, null);
  assert.equal(errorResult.query, "filter");
  assert.equal(errorResult.sort, "maker");
});

class CatalogError extends Error {}
function query(response, calls) {
  const builder = Object.fromEntries(["select", "eq", "order", "or", "in", "neq", "limit", "range"].map(method => [method, (...args) => { calls.push([method, ...args]); return builder; }]));
  builder.then = (resolve, reject) => Promise.resolve(response).then(resolve, reject);
  builder.maybeSingle = async () => response;
  return builder;
}

test("catalog series pagination retains the publication filter and stable ordering", async () => {
  const calls = [];
  const rows = [{ id: "series-97" }];
  const loaded = await moduleAt("src/lib/queries/catalog.ts", {
    "@/lib/supabase/server": { createClient: async () => ({ from: table => {
      assert.equal(table, "videos");
      return query({ data: rows, error: null }, calls);
    } }) },
    "@/lib/queries/public-works": { toWorkDetails: rows => rows ?? [] },
  });
  assert.equal(await loaded.getCatalogWorks({ series: "sample", limit: 97, offset: 96 }), rows);
  assert.ok(calls.some(call => JSON.stringify(call) === JSON.stringify(["eq", "is_published", true])));
  assert.ok(calls.some(call => JSON.stringify(call) === JSON.stringify(["eq", "series_name", "sample"])));
  assert.equal(calls.filter(call => call[0] === "order").at(-1)[1], "id");
  assert.deepEqual(calls.at(-1), ["range", 96, 192]);
});

async function tagLookup(tagResponse, worksResponse, calls) {
  const mod = await moduleAt("src/lib/queries/discovery.ts", {
    "@/lib/supabase/server": { createClient: async () => ({ from: table => {
      calls.push(["from", table]);
      return query(table === "tags" ? tagResponse : worksResponse, calls);
    } }) },
    "@/lib/queries/public-works": { getPopularWorksPeriod() {}, toWorkDetails: rows => rows ?? [] },
    "@/lib/recommendations/provider": { weightedRecommendationProvider: {} },
    "@/lib/queries/catalog": { PublicCatalogUnavailableError: CatalogError },
  });
  return mod.getTagWorks;
}

test("tag pagination filters published works through the FK join before ordered range", async () => {
  const calls = [];
  const rows = [{ id: "published-97" }];
  const getTagWorks = await tagLookup({ data: { id: "tag" }, error: null }, { data: rows, error: null }, calls);
  assert.equal(await getTagWorks("sample", 97, 96), rows);
  assert.ok(calls.some(call => JSON.stringify(call) === JSON.stringify(["select", "*,video_tags!inner(tag_id)"])));
  assert.ok(calls.some(call => JSON.stringify(call) === JSON.stringify(["eq", "is_published", true])));
  assert.ok(calls.some(call => JSON.stringify(call) === JSON.stringify(["eq", "video_tags.tag_id", "tag"])));
  assert.deepEqual(calls.filter(call => call[0] === "order").map(call => call[1]), ["popularity", "created_at", "id"]);
  assert.deepEqual(calls.at(-1), ["range", 96, 192]);
  assert.equal(calls.some(call => call[0] === "from" && call[1] === "video_tags"), false);
});

test("tag lookup and joined query errors reject, but missing tags return an empty result", async () => {
  for (const stage of ["tag", "works"]) {
    const lookup = await tagLookup({ data: { id: "tag" }, error: stage === "tag" ? {} : null }, { data: null, error: stage === "works" ? {} : null }, []);
    await assert.rejects(lookup("sample"), CatalogError);
  }
  const lookup = await tagLookup({ data: null, error: null }, { data: null, error: null }, []);
  assert.deepEqual(plain(await lookup("missing")), []);
});

async function actressQuery({ rpcError = false, fallbackError = false } = {}) {
  const calls = [];
  const loaded = await moduleAt("src/lib/queries/actress-page.ts", {
    "@/lib/supabase/server": { createClient: async () => ({
      rpc: async (name, args) => {
        calls.push(["rpc", name, args]);
        return { data: name === "count_actress_works" ? 200 : [], error: rpcError ? {} : null };
      },
      from: table => query({ data: [], count: 200, error: table === "videos" && fallbackError ? {} : null }, calls),
    }) },
    "@/lib/queries/public-works": { toWorkDetails: rows => rows ?? [] },
    "@/lib/queries/catalog": { PublicCatalogUnavailableError: CatalogError },
  });
  return { lookup: loaded.getActressPageData, calls };
}

test("actress RPC gets page 2 offset and fallback sorting has a unique tie breaker", async () => {
  const options = { query: "", sort: "popular", page: 2, pageSize: 96 };
  for (const rpcError of [false, true]) {
    const { lookup, calls } = await actressQuery({ rpcError });
    await lookup("sample", options);
    assert.equal(calls.find(call => call[1] === "get_actress_works")[2].result_offset, 96);
    if (rpcError) {
      assert.ok(calls.some(call => JSON.stringify(call) === JSON.stringify(["range", 96, 191])));
      const order = calls.filter(call => call[0] === "order").map(call => call[1]);
      assert.deepEqual(order.slice(0, 3), ["popularity", "created_at", "id"]);
    }
  }
});

test("actress RPC plus fallback failure is not converted into an empty profile", async () => {
  const { lookup } = await actressQuery({ rpcError: true, fallbackError: true });
  await assert.rejects(lookup("sample", { query: "", sort: "popular", page: 1, pageSize: 96 }), CatalogError);
});
