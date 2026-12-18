import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import vm from "node:vm";
import { test } from "node:test";
import ts from "typescript";
import * as jsx from "react/jsx-runtime";
import { z } from "zod";

// Run the real components/route with browser, React hook state and database I/O controlled.
async function moduleAt(file, stubs, globals = {}) {
  const source = await readFile(new URL(`../${file}`, import.meta.url), "utf8");
  const code = ts.transpileModule(source, { compilerOptions: {
    module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX,
  } }).outputText;
  const context = vm.createContext({ console: { error() {} }, URL, URLSearchParams, Response, ...globals });
  const module = new vm.SourceTextModule(code, { context, identifier: file });
  await module.link(specifier => {
    assert.ok(Object.hasOwn(stubs, specifier), `Unexpected dependency: ${specifier}`);
    const values = stubs[specifier];
    return new vm.SyntheticModule(Object.keys(values), function () {
      for (const [key, value] of Object.entries(values)) this.setExport(key, value);
    }, { context });
  });
  await module.evaluate();
  return module.namespace;
}

function hooks() {
  const values = [], effects = [];
  let cursor = 0, effectCursor = 0, pending = [], dirty = false;
  return {
    react: {
      useState(initial) {
        const index = cursor++;
        if (!(index in values)) values[index] = typeof initial === "function" ? initial() : initial;
        return [values[index], value => {
          const next = typeof value === "function" ? value(values[index]) : value;
          if (!Object.is(next, values[index])) { values[index] = next; dirty = true; }
        }];
      },
      useRef(initial) {
        const index = cursor++;
        return values[index] ??= { current: initial };
      },
      useEffect(effect, dependencies) {
        const index = effectCursor++;
        if (!effects[index] || dependencies.some((value, i) => !Object.is(value, effects[index][i]))) {
          effects[index] = dependencies;
          pending.push(effect);
        }
      },
    },
    render(component) {
      for (let attempt = 0; attempt < 5; attempt++) {
        cursor = 0; effectCursor = 0; pending = []; dirty = false;
        const tree = component();
        pending.forEach(effect => effect());
        if (!dirty) return tree;
      }
      throw new Error("Unstable render");
    },
  };
}

function nodes(tree) {
  if (Array.isArray(tree)) return tree.flatMap(nodes);
  if (!tree || typeof tree !== "object") return [];
  return [tree, ...nodes(tree.props?.children)];
}
const find = (tree, predicate) => nodes(tree).find(predicate);
const button = tree => find(tree, node => node.type === "button");
const status = tree => find(tree, node => node.props?.role === "status");

async function contactForm(fetch) {
  const state = hooks();
  const { ContactForm } = await moduleAt("src/components/contact-form.tsx", {
    react: state.react, "react/jsx-runtime": jsx,
  }, {
    fetch,
    FormData: class { constructor(form) { assert.equal(form.kind, "test-form"); } entries() { return [["name", "Test"]]; } },
  });
  let resets = 0;
  const form = { kind: "test-form", reset() { resets++; } };
  return {
    render: () => state.render(ContactForm),
    event: () => ({ preventDefault() {}, currentTarget: form }),
    resets: () => resets,
  };
}

test("accepted contact resets the captured form after React releases currentTarget", async () => {
  const response = Promise.withResolvers();
  const form = await contactForm(() => response.promise);
  const event = form.event();
  const pending = form.render().props.onSubmit(event);
  event.currentTarget = null;
  response.resolve(Response.json({ accepted: true }, { status: 201 }));
  await assert.doesNotReject(pending);
  assert.equal(form.resets(), 1);
  assert.match(status(form.render()).props.children, /受け付けました/);
});

test("network failure restores contact submission and preserves input for retry", async () => {
  let calls = 0;
  const form = await contactForm(async () => {
    calls++;
    if (calls === 1) throw new TypeError("Failed to fetch");
    return Response.json({ accepted: true }, { status: 201 });
  });
  await assert.doesNotReject(form.render().props.onSubmit(form.event()));
  assert.equal(button(form.render()).props.disabled, false);
  assert.match(status(form.render()).props.children, /送信できません/);
  assert.equal(form.resets(), 0);
  await form.render().props.onSubmit(form.event());
  assert.equal(form.resets(), 1);
});

test("repeated submit events produce one in-flight contact request", async () => {
  const response = Promise.withResolvers();
  let calls = 0;
  const form = await contactForm(() => { calls++; return response.promise; });
  const submit = form.render().props.onSubmit;
  const pending = [submit(form.event()), submit(form.event())];
  response.resolve(Response.json({ accepted: true }, { status: 201 }));
  await Promise.allSettled(pending);
  assert.equal(calls, 1);
  assert.equal(form.resets(), 1);
});

test("non-JSON server errors do not reset contact input or leave submission disabled", async () => {
  const form = await contactForm(async () => new Response("Unavailable", { status: 503 }));
  await form.render().props.onSubmit(form.event());
  assert.equal(form.resets(), 0);
  assert.equal(button(form.render()).props.disabled, false);
  assert.match(status(form.render()).props.children, /送信できません/);
});

const payload = { name: " Test ", email: "test@example.test", subject: "一般のお問い合わせ", message: "Test message for validation", consent: "yes" };
async function contactApi(createAdminClient) {
  return (await moduleAt("src/app/api/contact/route.ts", {
    zod: { z }, "next/server": { NextResponse: { json: (value, init) => Response.json(value, init) } },
    "@/lib/supabase/admin": { createAdminClient },
  })).POST;
}
const request = value => new Request("https://example.test/api/contact", {
  method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(value),
});

for (const failure of ["client", "insert", "returned error"]) {
  test(`contact API returns a retryable generic response for ${failure} failure`, async () => {
    const post = await contactApi(() => {
      if (failure === "client") throw new Error("internal configuration");
      return { from: () => ({ insert: async () => {
        if (failure === "insert") throw new Error("internal database details");
        return { error: { message: "internal database details" } };
      } }) };
    });
    const result = await post(request(payload));
    assert.equal(result.status, 503);
    assert.equal(result.headers.get("Retry-After"), "30");
    assert.equal(result.headers.get("Cache-Control"), "no-store");
    assert.deepEqual(await result.json(), { error: "送信できませんでした。時間をおいてお試しください。" });
  });
}

test("contact API validates input before writing and only accepts successful writes", async () => {
  const writes = [];
  const post = await contactApi(() => ({ from: table => ({ insert: async row => { writes.push({ table, row }); return { error: null }; } }) }));
  assert.equal((await post(request({ ...payload, consent: "no" }))).status, 400);
  assert.equal((await post(request({ ...payload, company: "spam" }))).status, 400);
  assert.equal(writes.length, 0);
  const result = await post(request(payload));
  assert.equal(result.status, 201);
  assert.deepEqual(await result.json(), { accepted: true });
  assert.equal(writes.length, 1);
  assert.equal(writes[0].table, "contact_messages");
  assert.equal(writes[0].row.name, "Test");
});

async function searchBox(initialQuery) {
  const state = hooks();
  let params = new URLSearchParams({ q: initialQuery });
  const { SearchBox } = await moduleAt("src/components/search-box.tsx", {
    react: state.react, "react/jsx-runtime": jsx,
    "lucide-react": { LoaderCircle: () => null, Search: () => null },
    "next/navigation": { useRouter: () => ({ push() {} }), usePathname: () => "/search", useSearchParams: () => params },
  });
  return { render: () => state.render(SearchBox), navigate: q => { params = new URLSearchParams({ q }); } };
}
const searchInput = tree => find(tree, node => node.type === "input" && node.props["aria-label"] === "検索");

test("direct search results show the current URL query in the search input", async () => {
  const search = await searchBox("AQUCO00170");
  assert.equal(searchInput(search.render()).props.value, "AQUCO00170");
});

test("back/forward query changes update the search input", async () => {
  const search = await searchBox("AQUCO00170");
  searchInput(search.render()).props.onChange({ target: { value: "draft" } });
  search.navigate("メーカー名");
  assert.equal(searchInput(search.render()).props.value, "メーカー名");
});

test("typing is preserved while the URL query stays unchanged", async () => {
  const search = await searchBox("AQUCO00170");
  searchInput(search.render()).props.onChange({ target: { value: "new query" } });
  assert.equal(searchInput(search.render()).props.value, "new query");
});
