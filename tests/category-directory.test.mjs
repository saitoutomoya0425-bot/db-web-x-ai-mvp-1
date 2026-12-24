import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import vm from "node:vm";
import { test } from "node:test";
import ts from "typescript";
import * as jsx from "react/jsx-runtime";

async function moduleAt(file, stubs = {}) {
  const source = await readFile(new URL(`../${file}`, import.meta.url), "utf8");
  const code = ts.transpileModule(source, { compilerOptions: {
    module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX,
  } }).outputText;
  const context = vm.createContext({ URLSearchParams, console });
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
class Unavailable extends Error {}
async function directory(rpc = async () => ({ data: [], error: null })) {
  return moduleAt("src/lib/queries/category-directory.ts", {
    "server-only": {}, "react": { cache: fn => fn },
    "@/lib/supabase/server": { createClient: async () => ({ rpc }) },
    "@/lib/queries/catalog": { PublicCatalogUnavailableError: Unavailable },
    "@/lib/queries/entity-page-navigation": navigation,
  });
}
const api = await directory();
const defaults = { page: 1, query: "", sort: "works" };
const fixture = n => Array.from({ length: n }, (_, i) => ({ name: `Maker ${String(i).padStart(4, "0")}`, work_count: n - i, popularity: 0 }));
const plain = value => JSON.parse(JSON.stringify(value));

test("bounded input rejects invalid pages, repeated parameters and oversized queries", () => {
  assert.deepEqual(plain(api.parseDirectoryInput({})), defaults);
  assert.deepEqual(plain(api.parseDirectoryInput({ q: "  テスト  ", sort: "name", page: "2" })), { page: 2, query: "テスト", sort: "name" });
  for (const input of [{ page: "0" }, { page: "1e2" }, { page: "1.1" }, { page: "10001" }, { page: ["2"] }, { q: ["a", "b"] }, { q: "a".repeat(81) }, { sort: "popular" }, { sort: ["name"] }]) {
    assert.equal(api.parseDirectoryInput(input), null);
  }
});

test("links preserve filter and sort while page one has no page parameter", () => {
  assert.equal(api.directoryHref("maker", defaults), "/makers");
  const url = new URL(api.directoryHref("genre", { page: 2, query: "A&B / Ｃ", sort: "name" }), "https://test.invalid");
  assert.deepEqual(Object.fromEntries(url.searchParams), { q: "A&B / Ｃ", sort: "name", page: "2" });
});

for (const kind of ["maker", "genre"]) test(`${kind} reads all published RPC facets even below the requested batch size`, async () => {
  const rows = fixture(283), offsets = [];
  const mod = await directory(async (name, args) => {
    assert.equal(name, `get_catalog_${kind === "maker" ? "makers" : "genres"}`);
    assert.equal(args.result_limit, 200);
    offsets.push(args.result_offset);
    return { data: rows.slice(args.result_offset, args.result_offset + 37), error: null };
  });
  assert.deepEqual(plain(await mod.getDirectoryFacets(kind)), rows);
  assert.deepEqual(offsets, [0, 37, 74, 111, 148, 185, 222, 259, 283]);
});

test("later RPC failure does not return partial data or query private fallback tables", async () => {
  let calls = 0;
  const mod = await directory(async () => ++calls === 1 ? { data: fixture(200), error: null } : { data: null, error: new Error("private details") });
  await assert.rejects(mod.getDirectoryFacets("maker"), Unavailable);
  assert.equal(calls, 2);
});

test("duplicate pages, invalid rows and exhausted request budgets fail closed", async () => {
  for (const rows of [[{ name: "", work_count: 2 }], [{ name: "A", work_count: 0 }], [{ name: "A", work_count: 1.5 }], null]) {
    const mod = await directory(async () => ({ data: rows, error: null }));
    await assert.rejects(mod.getDirectoryFacets("maker"), Unavailable);
  }
  const duplicate = await directory(async () => ({ data: fixture(1), error: null }));
  await assert.rejects(duplicate.getDirectoryFacets("maker"), Unavailable);
  let calls = 0;
  const endless = await directory(async () => ({ data: [{ name: `row${++calls}`, work_count: 1 }], error: null }));
  await assert.rejects(endless.getDirectoryFacets("genre"), Unavailable);
  assert.equal(calls, 20);
});

test("every facet is reachable with stable pagination and no mutation or overlap", () => {
  const rows = fixture(283).reverse(), before = JSON.stringify(rows), all = [];
  for (let page = 1; page <= 5; page++) {
    const selected = api.selectDirectoryPage(rows, { ...defaults, page });
    assert.equal(selected.totalPages, 5);
    assert.equal(selected.items.length, page === 5 ? 43 : 60);
    all.push(...selected.items.map(x => x.name));
  }
  assert.equal(all.length, new Set(all).size);
  assert.equal(all.length, 283);
  assert.equal(JSON.stringify(rows), before);
});

test("filters normalize width and case; counts and name sorts remain deterministic", () => {
  const rows = [{ name: "Ｓ１", work_count: 10 }, { name: "s1 studio", work_count: 12 }, { name: "Madonna", work_count: 200 }];
  assert.deepEqual(plain(api.selectDirectoryPage(rows, { ...defaults, query: "S1" }).items.map(x => x.name)), ["s1 studio", "Ｓ１"]);
  assert.equal(api.selectDirectoryPage(rows, { ...defaults, query: "missing" }).total, 0);
  const tied = fixture(121).map(x => ({ ...x, work_count: 1 })).reverse();
  assert.deepEqual(plain(api.selectDirectoryPage(tied, { ...defaults, sort: "name" }).items), fixture(121).slice(0, 60).map(x => ({ ...x, work_count: 1 })));
});

const Link = () => null;
const missing = new Error("NOT_FOUND");
function nodes(tree) {
  if (Array.isArray(tree)) return tree.flatMap(nodes);
  if (!tree || typeof tree !== "object") return [];
  return [tree, ...nodes(tree.props?.children)];
}
async function component(lookup) {
  return moduleAt("src/components/category-directory-page.tsx", {
    "react/jsx-runtime": jsx,
    "next/link": { default: Link }, "next/navigation": { notFound: () => { throw missing; } },
    "lucide-react": { Factory: () => null, Tags: () => null, Search: () => null, ArrowUpRight: () => null },
    "@/components/breadcrumbs": { Breadcrumbs: () => null },
    "@/lib/queries/category-directory": { ...api, getDirectoryFacets: lookup },
  });
}

test("page-specific canonicals are indexable; search and alternate sorts are noindex,follow", async () => {
  const { categoryDirectoryMetadata: metadata } = await component(async () => []);
  assert.equal(metadata("maker", { page: "2" }).alternates.canonical, "/makers?page=2");
  assert.equal(metadata("maker", { page: "2" }).robots.index, true);
  for (const input of [{ q: "a" }, { sort: "name" }, { page: "0" }]) {
    assert.equal(metadata("genre", input).robots.index, false);
    assert.equal(metadata("genre", input).robots.follow, true);
  }
});

test("real links preserve conditions and the GET form resets pagination", async () => {
  const { CategoryDirectoryPage: Page } = await component(async () => fixture(181));
  const tree = nodes(await Page({ kind: "maker", input: { page: "2", q: "Maker", sort: "name" } }));
  const next = tree.find(n => n.props?.rel === "next");
  const prev = tree.find(n => n.props?.rel === "prev");
  assert.equal(next.props.href, "/makers?q=Maker&sort=name&page=3");
  assert.equal(prev.props.href, "/makers?q=Maker&sort=name");
  assert.equal(tree.find(n => n.type === "form").props.method, "get");
  assert.ok(!tree.some(n => n.type === "input" && n.props.name === "page"));
  assert.equal(tree.filter(n => n.type === Link && n.props.href.startsWith("/maker/")).length, 60);
});

test("invalid and out-of-range pages are 404 while valid no-match is an empty result", async () => {
  let calls = 0;
  const { CategoryDirectoryPage: Page } = await component(async () => { calls++; return fixture(3); });
  await assert.rejects(Page({ kind: "maker", input: { page: "-1" } }), e => e === missing);
  assert.equal(calls, 0);
  await assert.rejects(Page({ kind: "maker", input: { page: "2" } }), e => e === missing);
  const empty = nodes(await Page({ kind: "maker", input: { q: "missing" } }));
  assert.ok(!empty.some(n => n.props?.role === "alert"));
  assert.equal(empty.filter(n => n.type === Link && n.props.href.startsWith("/maker/")).length, 0);
});

test("database failure renders generic retry with current filters and page", async () => {
  const { CategoryDirectoryPage: Page } = await component(async () => { throw new Error("private details"); });
  const tree = nodes(await Page({ kind: "genre", input: { page: "2", q: "a", sort: "name" } }));
  assert.ok(tree.some(n => n.props?.role === "alert"));
  assert.equal(tree.find(n => n.type === "a").props.href, "/genres?q=a&sort=name&page=2");
  assert.ok(!JSON.stringify(tree).includes("private details"));
});

test("category navigation is visible on desktop and mobile and highlights detail pages", async () => {
  const { SiteHeader } = await moduleAt("src/components/site-header.tsx", {
    "react/jsx-runtime": jsx, "next/link": { default: Link },
    "lucide-react": { Clapperboard: () => null, Menu: () => null, X: () => null },
    "next/navigation": { usePathname: () => "/maker/example" }, "react": { useState: () => [true, () => {}] },
  });
  const tree = nodes(SiteHeader({ creatorsEnabled: true }));
  const categories = tree.filter(n => n.type === Link && n.props.href === "/genres");
  assert.equal(categories.length, 2);
  assert.ok(categories.every(n => n.props["aria-current"] === "page"));
  assert.ok(tree.some(n => n.type === "nav" && n.props.className.includes("lg:flex")));
  assert.ok(tree.some(n => n.type === "button" && n.props.className.includes("lg:hidden")));
});
