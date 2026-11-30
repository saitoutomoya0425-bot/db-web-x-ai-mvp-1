import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import {
  PUBLIC_SEARCH_UNAVAILABLE_CODE,
  PublicSearchUnavailableError,
  publicSearchUnavailableResponse,
  requireSuccessfulSearch,
  searchWithFallback,
} from "../src/lib/queries/search-outcome.ts";
import { searchHref } from "../src/lib/queries/search-navigation.ts";

test("a successful search returns matching rows without running fallback", async () => {
  let fallbackCalls = 0;
  const rows = await searchWithFallback({
    primary: async () => ({ data: [{ id: "work-1" }], error: null }),
    fallback: async () => {
      fallbackCalls += 1;
      return { data: [], error: null };
    },
  });

  assert.deepEqual(rows, [{ id: "work-1" }]);
  assert.equal(fallbackCalls, 0);
});

test("a successful zero-result search remains a normal empty result", async () => {
  const rows = await searchWithFallback({
    primary: async () => ({ data: [], error: null }),
    fallback: async () => ({ data: [{ id: "unexpected" }], error: null }),
  });

  assert.deepEqual(rows, []);
  assert.deepEqual(requireSuccessfulSearch({ data: [], error: null }), []);
});

test("a successful fallback supplies results after the RPC fails", async () => {
  const rows = await searchWithFallback({
    primary: async () => ({ data: null, error: new Error("rpc unavailable") }),
    fallback: async () => ({ data: [{ id: "fallback-work" }], error: null }),
  });
  const emptyRows = await searchWithFallback({
    primary: async () => ({ data: null, error: new Error("rpc unavailable") }),
    fallback: async () => ({ data: [], error: null }),
  });

  assert.deepEqual(rows, [{ id: "fallback-work" }]);
  assert.deepEqual(emptyRows, []);
});

test("failure of both search paths raises a typed stable error", async () => {
  let reported = false;
  await assert.rejects(
    searchWithFallback({
      primary: async () => ({ data: null, error: new Error("rpc unavailable") }),
      fallback: async () => ({ data: null, error: new Error("table unavailable") }),
      onFailure: () => { reported = true; },
    }),
    (error) => {
      assert.ok(error instanceof PublicSearchUnavailableError);
      assert.equal(error.code, PUBLIC_SEARCH_UNAVAILABLE_CODE);
      assert.equal(error.message, "Public search is temporarily unavailable");
      return true;
    },
  );
  assert.equal(reported, true);
  assert.throws(
    () => requireSuccessfulSearch({ data: null, error: new Error("filtered search unavailable") }),
    PublicSearchUnavailableError,
  );
});

test("page and API wire the failure outcome to retry UI and HTTP 503", async () => {
  const [page, api] = await Promise.all([
    readFile(new URL("../src/app/search/page.tsx", import.meta.url), "utf8"),
    readFile(new URL("../src/app/api/search/route.ts", import.meta.url), "utf8"),
  ]);

  assert.match(page, /一時的に検索できません/);
  assert.match(page, /<a href=\{retryHref\}/);
  assert.match(page, />再試行<\/a>/);
  assert.match(page, /&& !searchError &&/);
  assert.match(api, /publicSearchUnavailableResponse\(\)/);

  const response = publicSearchUnavailableResponse();
  assert.equal(response.status, 503);
  assert.equal(response.headers.get("Cache-Control"), "no-store");
  assert.equal(response.headers.get("Retry-After"), "30");
  assert.deepEqual(await response.json(), {
    error: "一時的に検索できません。時間をおいて再度お試しください。",
    code: PUBLIC_SEARCH_UNAVAILABLE_CODE,
  });
});

test("retry preserves the search state and runs the search again after recovery", async () => {
  const href = searchHref({
    q: "ABP 123",
    sort: "release",
    actress: "検索 女優",
    maker: "maker/name",
    series: "series & one",
    cursor: "cursor-token",
  });
  const retryUrl = new URL(href, "https://example.test");
  assert.equal(retryUrl.pathname, "/search");
  assert.deepEqual(Object.fromEntries(retryUrl.searchParams), {
    q: "ABP 123",
    sort: "release",
    actress: "検索 女優",
    maker: "maker/name",
    series: "series & one",
    cursor: "cursor-token",
  });

  let available = false;
  const runSearch = () => searchWithFallback({
    primary: async () => available
      ? { data: [{ id: "recovered-work" }], error: null }
      : { data: null, error: new Error("rpc unavailable") },
    fallback: async () => ({ data: null, error: new Error("fallback unavailable") }),
  });
  await assert.rejects(runSearch(), PublicSearchUnavailableError);
  available = true;
  assert.deepEqual(await runSearch(), [{ id: "recovered-work" }]);
});
