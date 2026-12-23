import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import vm from "node:vm";
import { test } from "node:test";
import ts from "typescript";
import * as jsx from "react/jsx-runtime";

async function moduleAt(file, stubs, errors = []) {
  const source = await readFile(new URL(`../${file}`, import.meta.url), "utf8");
  const code = ts.transpileModule(source, { compilerOptions: {
    module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX,
  } }).outputText;
  const context = vm.createContext({ console: { error: (...args) => errors.push(args) }, URLSearchParams });
  const loadedModule = new vm.SourceTextModule(code, { context, identifier: file });
  await loadedModule.link(specifier => {
    assert.ok(Object.hasOwn(stubs, specifier), `Unexpected dependency: ${specifier}`);
    const values = stubs[specifier];
    return new vm.SyntheticModule(Object.keys(values), function () {
      for (const [key, value] of Object.entries(values)) this.setExport(key, value);
    }, { context });
  });
  await loadedModule.evaluate();
  return loadedModule.namespace;
}

async function catalog(response) {
  const calls = [];
  const query = Object.fromEntries(["select", "eq", "order"].map(method => [method, (...args) => {
    calls.push([method, ...args]);
    return query;
  }]));
  query.range = async (...args) => { calls.push(["range", ...args]); return response; };
  const loadedModule = await moduleAt("src/lib/queries/catalog.ts", {
    "@/lib/supabase/server": { createClient: async () => ({ from: table => { assert.equal(table, "videos"); return query; } }) },
    "@/lib/queries/public-works": { toWorkDetails: rows => rows ?? [] },
  });
  return { ...loadedModule, calls };
}

test("successful catalog results retain published filters, order and pagination", async () => {
  const rows = [{ id: "work-1" }];
  const { getCatalogWorks, calls } = await catalog({ data: rows, error: null });
  assert.equal(await getCatalogWorks({ genre: "genre", maker: "maker", sort: "release", limit: 97, offset: 96 }), rows);
  assert.ok(calls.some(call => JSON.stringify(call) === JSON.stringify(["eq", "is_published", true])));
  assert.ok(calls.some(call => JSON.stringify(call) === JSON.stringify(["eq", "genre", "genre"])));
  assert.ok(calls.some(call => JSON.stringify(call) === JSON.stringify(["eq", "maker_name", "maker"])));
  assert.deepEqual(calls.at(-1), ["range", 96, 192]);
  assert.equal(calls.filter(call => call[0] === "order").at(-1)[1], "id");
});

test("a successful empty catalog remains an ordinary zero-result response", async () => {
  const rows = [];
  const { getCatalogWorks } = await catalog({ data: rows, error: null });
  assert.equal(await getCatalogWorks(), rows);
});

for (const data of [null, [{ id: "partial-row" }]]) {
  test(`a catalog database error rejects instead of returning ${data ? "partial" : "empty"} results`, async () => {
    const { getCatalogWorks, PublicCatalogUnavailableError } = await catalog({ data, error: { message: "internal database details" } });
    await assert.rejects(getCatalogWorks(), error => {
      assert.ok(error instanceof PublicCatalogUnavailableError);
      assert.equal(error.message, "Public catalog is temporarily unavailable");
      assert.equal(error.name, "PublicCatalogUnavailableError");
      assert.equal(JSON.stringify(error).includes("internal database details"), false);
      return true;
    });
  });
}

const Grid = () => null;
const missing = new Error("NOT_FOUND");
async function page(getSourceAwareCatalogWorks, errors = []) {
  return (await moduleAt("src/app/works/page.tsx", {
    "react/jsx-runtime": jsx,
    "next/link": { default: () => null },
    "next/navigation": { notFound: () => { throw missing; } },
    "@/components/catalog-sections": { CatalogSections: () => null },
    "@/lib/myfans/public-feature": { isMyFansPublicEnabled: () => false },
    "@/components/breadcrumbs": { Breadcrumbs: () => null },
    "@/components/source-aware-paginated-work-grid": { SourceAwarePaginatedWorkGrid: Grid },
    "@/lib/queries/source-aware-public": { getSourceAwareCatalogWorks },
  }, errors)).default;
}
function nodes(tree) {
  if (Array.isArray(tree)) return tree.flatMap(nodes);
  if (!tree || typeof tree !== "object") return [];
  return [tree, ...nodes(tree.props?.children)];
}
const render = (component, params = {}) => component({ searchParams: Promise.resolve(params) });
const result = (works = [], nextCursor = null) => ({ works, nextCursor, invalidCursor: false });

test("a failed catalog shows a generic alert and full retry without a false empty grid", async () => {
  const errors = [];
  const WorksPage = await page(async () => { throw new Error("internal database details"); }, errors);
  const tree = await render(WorksPage, { sort: "release", genre: "genre / one", maker: "maker & two", cursor: "cursor-token" });
  const all = nodes(tree);
  assert.equal(all.some(node => node.type === Grid), false);
  assert.ok(all.some(node => node.props?.role === "alert"));
  const retry = all.find(node => node.type === "a" && node.props.children === "再試行");
  const url = new URL(retry.props.href, "https://example.test");
  assert.equal(url.pathname, "/works");
  assert.equal(url.origin, "https://example.test");
  assert.deepEqual(Object.fromEntries(url.searchParams), { sort: "release", genre: "genre / one", maker: "maker & two", cursor: "cursor-token" });
  assert.equal(JSON.stringify(tree).includes("internal database details"), false);
  assert.deepEqual(errors, [["WorksPage catalog query failed"]]);
});

test("a successful empty catalog renders the normal grid without an outage or retry", async () => {
  const WorksPage = await page(async () => result());
  const all = nodes(await render(WorksPage));
  const grid = all.find(node => node.type === Grid);
  assert.ok(grid);
  assert.deepEqual(grid.props.works, []);
  assert.equal(grid.props.nextHref, null);
  assert.equal(all.some(node => node.props?.role === "alert"), false);
  assert.equal(all.some(node => node.type === "a" && node.props.children === "再試行"), false);
});

test("successful catalog pagination preserves the selected filters", async () => {
  const rows = [{ stableIdentity: "work-1" }];
  const WorksPage = await page(async options => {
    assert.equal(options.source, "fanza");
    assert.equal(options.cursor, "previous-cursor");
    return result(rows, "next-cursor");
  });
  const all = nodes(await render(WorksPage, { sort: "new", genre: "one", maker: "two", cursor: "previous-cursor" }));
  const grid = all.find(node => node.type === Grid);
  assert.equal(grid.props.works, rows);
  const url = new URL(grid.props.nextHref, "https://example.test");
  assert.deepEqual(Object.fromEntries(url.searchParams), { sort: "newest", genre: "one", maker: "two", cursor: "next-cursor" });
});

test("an invalid cursor still returns not found rather than a database outage", async () => {
  const WorksPage = await page(async () => ({ ...result(), invalidCursor: true }));
  await assert.rejects(render(WorksPage, { cursor: "invalid" }), error => error === missing);
});

test("retry after recovery returns works instead of keeping the outage state", async () => {
  let available = false;
  const rows = [{ stableIdentity: "recovered-work" }];
  const WorksPage = await page(async () => {
    if (!available) throw new Error("temporarily unavailable");
    return result(rows);
  });
  assert.ok(nodes(await render(WorksPage)).some(node => node.props?.role === "alert"));
  available = true;
  const all = nodes(await render(WorksPage));
  assert.equal(all.some(node => node.props?.role === "alert"), false);
  assert.equal(all.find(node => node.type === Grid).props.works, rows);
});
