import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import vm from "node:vm";
import { test } from "node:test";
import ts from "typescript";
import * as jsx from "react/jsx-runtime";
import { renderToStaticMarkup } from "react-dom/server";

async function moduleAt(path, stubs) {
  const source = await readFile(new URL(`../${path}`, import.meta.url), "utf8");
  const { outputText } = ts.transpileModule(source, { compilerOptions: {
    module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX,
  } });
  const context = vm.createContext({ URLSearchParams, console: { error() {} } });
  const mod = new vm.SourceTextModule(outputText, { context });
  await mod.link(name => {
    assert.ok(Object.hasOwn(stubs, name), `Unexpected dependency: ${name}`);
    const values = stubs[name];
    return new vm.SyntheticModule(Object.keys(values), function () {
      for (const [key, value] of Object.entries(values)) this.setExport(key, value);
    }, { context });
  });
  await mod.evaluate();
  return mod.namespace;
}

const admin = { app_metadata: { role: "admin" } };
const message = { id: "message-1", name: "テスト送信者", email: "contact@example.test", subject: "掲載情報の修正",
  message: "確認用の本文\n2行目", status: "unread", created_at: "2026-12-21T00:00:00Z" };

async function inboxModule({ user = admin, authError = null, fail, data = [message], queryError = null } = {}) {
  const calls = [];
  const query = {};
  for (const method of ["select", "order", "eq"]) query[method] = (...args) => { calls.push([method, ...args]); return query; };
  query.range = async (...args) => {
    calls.push(["range", ...args]);
    if (fail === "query") throw new Error("private database details");
    return { data, error: queryError };
  };
  const exports = await moduleAt("src/lib/queries/admin-contacts.ts", {
    "next/navigation": { redirect(url) { throw Object.assign(new Error("redirect"), { url }); } },
    "@/lib/supabase/server": { createClient: async () => {
      if (fail === "client") throw new Error("private config");
      return {
        auth: { getUser: async () => {
          calls.push(["getUser"]);
          if (fail === "auth") throw new Error("private auth details");
          return { data: { user }, error: authError };
        } },
        from(table) { calls.push(["from", table]); return query; },
      };
    } },
  });
  return { ...exports, calls };
}

for (const [name, options] of [
  ["anonymous", { user: null }],
  ["non-admin", { user: { app_metadata: { role: "member" } } }],
  ["self-editable role", { user: { user_metadata: { role: "admin" } } }],
  ["unverified admin", { user: admin, authError: new Error("expired") }],
]) test(`${name} cannot query contact messages`, async () => {
  const mod = await inboxModule(options);
  await assert.rejects(mod.loadAdminContacts({ status: "unread", page: "2" }), error =>
    error.url === "/admin/login?next=%2Fadmin%2Fcontacts%3Fstatus%3Dunread%26page%3D2");
  assert.equal(mod.calls.some(([method]) => method === "from"), false);
});

test("authorized inbox reads only contact fields and uses a bounded extra row for pagination", async () => {
  const data = Array.from({ length: 26 }, (_, id) => ({ ...message, id: String(id) }));
  const mod = await inboxModule({ data });
  const result = await mod.loadAdminContacts({});
  assert.equal(result.messages.length, 25);
  assert.equal(result.hasNext, true);
  assert.equal(result.error, false);
  assert.deepEqual(mod.calls.map(c => JSON.parse(JSON.stringify(c))), [
    ["getUser"], ["from", "contact_messages"], ["select", "id,name,email,subject,message,status,created_at"],
    ["order", "created_at", { ascending: false }], ["order", "id", { ascending: false }], ["range", 0, 25],
  ]);
});

test("status filter and next page retain their scope", async () => {
  const mod = await inboxModule();
  const result = await mod.loadAdminContacts({ status: "resolved", page: "3" });
  assert.equal(result.status, "resolved");
  assert.equal(result.page, 3);
  assert.equal(result.hasNext, false);
  assert.deepEqual(mod.calls.find(c => c[0] === "eq"), ["eq", "status", "resolved"]);
  assert.deepEqual(mod.calls.find(c => c[0] === "range"), ["range", 50, 75]);
  assert.equal(mod.contactInboxHref(result.status, 2), "/admin/contacts?status=resolved&page=2");
});

test("invalid, duplicate and prototype-like filters cannot reach the database", async () => {
  const mod = await inboxModule();
  for (const params of [{ status: "toString", page: "-1" }, { status: "__proto__", page: "1e9" },
    { status: ["unread", "spam"], page: ["2", "3"] }, { page: "Infinity" }, { page: "1.5" }]) {
    const result = mod.contactFilters(params);
    assert.equal(result.status, "all");
    assert.equal(result.page, 1);
  }
  assert.equal(mod.contactFilters({ page: "99999" }).page, 10000);
});

for (const [name, options] of [
  ["client failure", { fail: "client" }], ["authentication exception", { fail: "auth" }],
  ["query exception", { fail: "query" }], ["database error", { queryError: new Error("private DB error"), data: [message] }],
  ["missing query result", { data: null }],
]) test(`${name} returns no contact content and is distinct from an empty inbox`, async () => {
  const mod = await inboxModule(options);
  const result = await mod.loadAdminContacts({});
  assert.equal(result.error, true);
  assert.equal(result.messages.length, 0);
  assert.equal(result.hasNext, false);
  assert.equal(JSON.stringify(result).includes("private"), false);
});

test("a successful empty inbox is not an error", async () => {
  const mod = await inboxModule({ data: [] });
  const result = await mod.loadAdminContacts({});
  assert.equal(result.error, false);
  assert.equal(result.messages.length, 0);
});

async function view(inbox) {
  const mod = await inboxModule();
  const { ContactInboxView } = await moduleAt("src/components/admin/contact-inbox.tsx", {
    "react/jsx-runtime": jsx,
    "next/link": { default: props => jsx.jsx("a", props) },
    "@/lib/queries/admin-contacts": { CONTACT_STATUSES: mod.CONTACT_STATUSES, contactInboxHref: mod.contactInboxHref },
  });
  return renderToStaticMarkup(jsx.jsx(ContactInboxView, { inbox }));
}

test("contact content is rendered as escaped text, with Japanese time and safe mail links", async () => {
  const html = await view({ status: "all", page: 1, error: false, hasNext: false, messages: [{ ...message,
    name: "<script>alert(1)</script>", subject: '<img src=x onerror="alert(1)">', message: "<b>untrusted</b>\n2行目",
    email: 'test@example.test?subject=unexpected&body=unexpected',
  }] });
  assert.ok(!html.includes("<script>"));
  assert.ok(!html.includes("<img"));
  assert.ok(html.includes("&lt;b&gt;untrusted&lt;/b&gt;"));
  assert.ok(html.includes("mailto:test%40example.test%3Fsubject%3Dunexpected%26body%3Dunexpected"));
  assert.ok(html.includes("9:00"));
  assert.ok(html.includes("既読にはなりません"));
});

test("error view offers retry and never claims the inbox is empty", async () => {
  const html = await view({ status: "unread", page: 2, error: true, hasNext: false, messages: [] });
  assert.ok(html.includes('role="alert"'));
  assert.ok(html.includes("取得できませんでした"));
  assert.ok(!html.includes("お問い合わせはありません"));
  assert.ok(html.includes("/admin/contacts?status=unread&amp;page=2"));
  assert.ok(!html.includes("次のページ"));
});

test("filtered empty pages retain a route back to newer messages", async () => {
  const html = await view({ status: "resolved", page: 3, error: false, hasNext: false, messages: [] });
  assert.ok(html.includes("前のページに戻って"));
  assert.ok(html.includes("/admin/contacts?status=resolved&amp;page=2"));
  assert.ok(html.includes('href="/admin/contacts?status=resolved"'));
});

test("admin route is dynamic, noindex, and obtains its content through the authenticated loader", async () => {
  const calls = [];
  const page = await moduleAt("src/app/admin/contacts/page.tsx", {
    "react/jsx-runtime": jsx,
    "@/components/breadcrumbs": { Breadcrumbs: () => null },
    "@/components/admin/contact-inbox": { ContactInboxView: () => null },
    "@/lib/queries/admin-contacts": { loadAdminContacts: async params => { calls.push(params); return { error: false, messages: [] }; } },
  });
  assert.equal(page.dynamic, "force-dynamic");
  assert.equal(page.metadata.robots.index, false);
  await page.default({ searchParams: Promise.resolve({ status: "unread" }) });
  assert.deepEqual(calls, [{ status: "unread" }]);
});
