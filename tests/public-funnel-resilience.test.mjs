import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import { after, beforeEach, test } from "node:test";

// Exercise the real route handlers with only Next.js and database I/O replaced.
const mockUrl = `data:text/javascript,${encodeURIComponent(`
  export const state = {};
  export const createClient = (...args) => state.createClient(...args);
  export const cookies = (...args) => state.cookies(...args);
  export const getWorkByCode = (...args) => state.getWorkByCode(...args);
  export const searchVideos = (...args) => state.searchVideos(...args);
  export const normalizeCode = value => value.trim().toUpperCase();
  export const NextResponse = {
    redirect: (url, status = 307) => Response.redirect(url, status),
    json: (value, init) => Response.json(value, init),
  };
`)}`;
const { state } = await import(mockUrl);
const mockedModules = new Set([
  "next/server", "next/headers", "@/lib/supabase/server", "@/lib/queries/public-works",
]);
const hooks = registerHooks({
  resolve(specifier, context, nextResolve) {
    if (mockedModules.has(specifier)) return { url: mockUrl, shortCircuit: true };
    if (specifier.startsWith("@/")) {
      return { url: new URL(`../src/${specifier.slice(2)}.ts`, import.meta.url).href, shortCircuit: true };
    }
    return nextResolve(specifier, context);
  },
});
after(() => hooks.deregister());
const { saveSearchLog } = await import("../src/lib/search-log.ts");
const { GET: search } = await import("../src/app/api/search/route.ts");
const { GET: go } = await import("../src/app/go/[product_code]/route.ts");
const { PublicSearchUnavailableError } = await import("../src/lib/queries/search-outcome.ts");

const work = {
  id: "work-id", product_code: "TEST-001", title: "Test work",
  affiliate_url: "https://al.fanza.co.jp/?af_id=test-990",
  official_url: "https://video.dmm.co.jp/av/content/?id=test001",
};
let inserts;
beforeEach((t) => {
  t.mock.method(console, "error", () => {});
  inserts = [];
  state.work = { ...work };
  state.getWorkByCode = async () => state.work;
  state.searchVideos = async () => [state.work];
  state.cookies = async () => ({ get: () => undefined });
  state.createClient = async () => ({
    from: table => ({ insert: async row => { inserts.push({ table, row }); return { error: null }; } }),
  });
});
const goRequest = (headers) => go(
  new Request("https://example.test/go/TEST-001?store=fanza&source=work_detail", { headers }),
  { params: Promise.resolve({ product_code: "TEST-001" }) },
);

for (const failure of ["client", "cookies", "insert"]) {
  test(`search results and code lookup survive a ${failure} logging exception`, async () => {
    const reject = async () => { throw new Error("analytics unavailable"); };
    if (failure === "client") state.createClient = reject;
    if (failure === "cookies") state.cookies = reject;
    if (failure === "insert") state.createClient = async () => ({ from: () => ({ insert: reject }) });
    await assert.doesNotReject(saveSearchLog({ productCode: "TEST-001", source: "web_search" }));
    const response = await search(new Request("https://example.test/api/search?q=test"));
    assert.equal(response.status, 200);
    assert.equal((await response.json()).data[0].product_code, work.product_code);
    const lookup = await search(new Request("https://example.test/api/search?code=TEST-001"));
    assert.equal(lookup.status, 200);
    assert.equal((await lookup.json()).found, true);
  });
}

test("successful search logging preserves session and field limits", async () => {
  const session = "123e4567-e89b-42d3-a456-426614174000";
  state.cookies = async () => ({ get: () => ({ value: session }) });
  await saveSearchLog({ productCode: "test-001", source: "s".repeat(60), userAgent: "u".repeat(600), referrer: "r".repeat(1100) });
  assert.equal(inserts[0].table, "search_logs");
  assert.deepEqual(inserts[0].row, {
    product_code: "TEST-001", source: "s".repeat(50), user_agent: "u".repeat(500),
    referrer: "r".repeat(1000), session_id: session,
  });
});

test("a rejected analytics insert does not turn a genuine empty result into a 503", async () => {
  state.createClient = async () => ({ from: () => ({ insert: async () => ({ error: { message: "write unavailable" } }) }) });
  state.searchVideos = async () => [];
  const response = await search(new Request("https://example.test/api/search?q=no-match"));
  assert.equal(response.status, 200);
  assert.equal((await response.json()).count, 0);
});

test("a genuine search failure still returns retryable 503", async () => {
  state.searchVideos = async () => { throw new PublicSearchUnavailableError(); };
  const response = await search(new Request("https://example.test/api/search?q=test"));
  assert.equal(response.status, 503);
  assert.equal(response.headers.get("Retry-After"), "30");
});

for (const failure of ["client", "insert", "malformed session cookie"]) {
  test(`official CTA still redirects when analytics fails: ${failure}`, async () => {
    const reject = async () => { throw new Error("analytics unavailable"); };
    if (failure === "client") state.createClient = reject;
    if (failure === "insert") state.createClient = async () => ({ from: () => ({ insert: reject }) });
    const response = await goRequest(failure === "malformed session cookie" ? { cookie: "okazu_session=%invalid" } : undefined);
    assert.equal(response.status, 307);
    assert.equal(response.headers.get("Location"), work.affiliate_url);
  });
}

test("working CTA logging records the same selected destination", async () => {
  const response = await goRequest();
  assert.equal(response.headers.get("Location"), work.affiliate_url);
  assert.equal(inserts[0].table, "affiliate_clicks");
  assert.equal(inserts[0].row.destination_url, work.affiliate_url);
  assert.equal(inserts[0].row.product_code, work.product_code);
  assert.equal(inserts[0].row.store, "fanza");
});

test("invalid affiliate URL falls back to the verified official URL even if logging fails", async () => {
  state.work.affiliate_url = "https://untrusted.example/redirect";
  state.createClient = async () => { throw new Error("analytics unavailable"); };
  const response = await goRequest();
  assert.equal(response.headers.get("Location"), work.official_url);
});

test("no verified destination keeps the visitor on the work page", async () => {
  state.work.affiliate_url = "https://untrusted.example/redirect";
  state.work.official_url = null;
  const response = await goRequest();
  assert.equal(response.headers.get("Location"), "https://example.test/work/TEST-001");
});

test("a missing work returns home without creating a click", async () => {
  state.work = null;
  const response = await goRequest();
  assert.equal(response.headers.get("Location"), "https://example.test/");
  assert.equal(inserts.length, 0);
});

test("catalog lookup failures are not swallowed as analytics failures", async () => {
  state.getWorkByCode = async () => { throw new Error("catalog unavailable"); };
  await assert.rejects(goRequest(), /catalog unavailable/);
  assert.equal(inserts.length, 0);
});
