import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import vm from "node:vm";
import { test } from "node:test";
import ts from "typescript";
import * as jsx from "react/jsx-runtime";
import { renderToStaticMarkup } from "react-dom/server";

async function moduleAt(path, stubs = {}, globals = {}) {
  const source = await readFile(new URL(`../${path}`, import.meta.url), "utf8");
  const { outputText } = ts.transpileModule(source, { compilerOptions: {
    module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX,
  } });
  const context = vm.createContext({ URLSearchParams, TextEncoder, ...globals });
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

const helper = await moduleAt("src/lib/auth/password-recovery.ts");
const admin = { app_metadata: { role: "admin" } };
const callback = { kind: "implicit", access_token: "fixture-access", refresh_token: "fixture-refresh" };
const password = "Fixture-only-password";

function fakeAuth({ user = admin, authError = null, setError = null, codeError = null,
  updateError = null, throwAt } = {}) {
  const calls = [];
  return { calls,
    async setSession(input) { calls.push(["setSession", input]); if (throwAt === "setSession") throw Error("private"); return { error: setError }; },
    async exchangeCodeForSession(code) { calls.push(["exchange", code]); return { error: codeError }; },
    async getUser() { calls.push(["getUser"]); if (throwAt === "getUser") throw Error("private"); return { data: { user }, error: authError }; },
    async updateUser(input) { calls.push(["updateUser", input]); if (throwAt === "updateUser") throw Error("private"); return { error: updateError }; },
    async signOut(options) { calls.push(["signOut", options]); if (throwAt === "signOut") throw Error("private"); return { error: null }; },
  };
}

test("Dashboard implicit recovery and PKCE callbacks are recognized", () => {
  const implicit = helper.readRecoveryCallback("#access_token=fixture-access&refresh_token=fixture-refresh&type=recovery", "");
  assert.equal(implicit.kind, "implicit");
  assert.equal(implicit.access_token, "fixture-access");
  assert.equal(helper.readRecoveryCallback("", "?code=fixture-code").kind, "code");
  assert.equal(helper.readRecoveryCallback("", "?next=https://untrusted.test").kind, "existing");
});

test("malformed, mixed, non-recovery and expired callbacks cannot fall back to an existing session", () => {
  for (const [hash, query] of [
    ["#access_token=a&refresh_token=b&type=signup", ""],
    ["#access_token=a&refresh_token=b&type=recovery", "?code=c"],
    ["#access_token=a&access_token=b&refresh_token=c&type=recovery", ""],
    ["#access_token=a&type=recovery", ""],
    ["#type=recovery", ""],
    ["#error=access_denied&error_description=private", ""],
    ["", "?error_code=otp_expired"],
    ["", "?code=a&code=b"],
    ["", "?code="],
  ]) assert.equal(helper.readRecoveryCallback(hash, query).kind, "invalid");
});

test("recovery verifies the user with Auth after setting the session", async () => {
  const auth = fakeAuth();
  assert.equal(await helper.verifyRecoverySession(auth, callback), true);
  assert.deepEqual(auth.calls.map(c => c[0]), ["setSession", "getUser"]);
  assert.equal(auth.calls[0][1].refresh_token, "fixture-refresh");
});

test("PKCE is exchanged exactly once before checking the user", async () => {
  const auth = fakeAuth();
  assert.equal(await helper.verifyRecoverySession(auth, { kind: "code", code: "fixture-code" }), true);
  assert.deepEqual(auth.calls, [["exchange", "fixture-code"], ["getUser"]]);
});

for (const [label, options] of [
  ["missing user", { user: null }],
  ["non-admin", { user: { app_metadata: { role: "member" } } }],
  ["self-editable role", { user: { user_metadata: { role: "admin" } } }],
  ["unverified user", { authError: new Error("private") }],
  ["Auth exception", { throwAt: "getUser" }],
]) test(`${label} cannot use the password form or update a password`, async () => {
  const auth = fakeAuth(options);
  assert.equal(await helper.verifyRecoverySession(auth, { kind: "existing" }), false);
  assert.equal(await helper.changeRecoveryPassword(auth, password, password), "unauthorized");
  assert.equal(auth.calls.some(c => c[0] === "updateUser"), false);
});

test("invalid or rejected callbacks stop without checking any old session", async () => {
  for (const [input, options, count] of [
    [{ kind: "invalid" }, {}, 0], [callback, { setError: new Error("private") }, 1],
    [callback, { throwAt: "setSession" }, 1],
    [{ kind: "code", code: "fixture-code" }, { codeError: new Error("private") }, 1],
  ]) {
    const auth = fakeAuth(options);
    assert.equal(await helper.verifyRecoverySession(auth, input), false);
    assert.equal(auth.calls.length, count);
    assert.equal(auth.calls.some(c => c[0] === "getUser"), false);
  }
});

test("invalid lengths and confirmation mismatch never send the password", async () => {
  const auth = fakeAuth();
  assert.equal(await helper.changeRecoveryPassword(auth, "short", "short"), "length");
  assert.equal(await helper.changeRecoveryPassword(auth, "a".repeat(73), "a".repeat(73)), "too-long");
  assert.equal(await helper.changeRecoveryPassword(auth, password, "different-confirmation"), "mismatch");
  assert.equal(auth.calls.length, 0);
});

test("multibyte password limits are checked before sending and accept the boundary", async () => {
  const auth = fakeAuth();
  const overLimit = "あ".repeat(25);
  assert.equal(await helper.changeRecoveryPassword(auth, overLimit, overLimit), "too-long");
  assert.equal(auth.calls.length, 0);
  const atLimit = "あ".repeat(24);
  assert.equal(await helper.changeRecoveryPassword(auth, atLimit, atLimit), "success");
});

test("password update is authorized again and only changes the current user's password", async () => {
  const auth = fakeAuth();
  assert.equal(await helper.changeRecoveryPassword(auth, password, password), "success");
  assert.deepEqual(auth.calls.map(c => c[0]), ["getUser", "updateUser", "signOut"]);
  assert.deepEqual(Object.keys(auth.calls[1][1]), ["password"]);
  assert.equal(auth.calls[1][1].password, password);
  assert.equal(auth.calls[2][1].scope, "local");
});

test("update errors stay generic and a local sign-out error cannot undo reported success", async () => {
  for (const options of [{ updateError: new Error("private") }, { throwAt: "updateUser" }]) {
    const auth = fakeAuth(options);
    assert.equal(await helper.changeRecoveryPassword(auth, password, password), "failed");
    assert.equal(auth.calls.some(c => c[0] === "signOut"), false);
  }
  assert.equal(await helper.changeRecoveryPassword(fakeAuth({ throwAt: "signOut" }), password, password), "success");
});

async function resetMarkup(state) {
  let hook = 0;
  const { PasswordResetForm } = await moduleAt("src/components/admin/password-reset-form.tsx", {
    "react/jsx-runtime": jsx,
    "next/link": { default: props => jsx.jsx("a", props) },
    "react": { useState: initial => [hook++ === 0 ? state : initial, () => {}], useRef: value => ({ current: value }), useEffect() {} },
    "@/lib/supabase/client": { createClient() { throw Error("No Auth during rendering"); } },
    "@/lib/auth/password-recovery": helper,
  });
  return renderToStaticMarkup(jsx.jsx(PasswordResetForm, {}));
}

test("loading and invalid states never render a password input", async () => {
  for (const state of ["checking", "invalid"]) assert.ok(!(await resetMarkup(state)).includes('type="password"'));
  assert.ok((await resetMarkup("invalid")).includes('href="/auth/forgot-password"'));
});

test("verified form uses confirmation and new-password autocomplete; success uses fixed login", async () => {
  const ready = await resetMarkup("ready");
  assert.equal((ready.match(/type="password"/g) || []).length, 2);
  assert.equal((ready.match(/autoComplete="new-password"/g) || []).length, 2);
  assert.ok(ready.includes('minLength="12"'));
  const success = await resetMarkup("success");
  assert.ok(!success.includes('type="password"'));
  assert.ok(success.includes('href="/admin/login?next=%2Fadmin%2Fcontacts"'));
});

test("recovery routes are noindex and suppress referrers", async () => {
  for (const [path, exportName, componentPath] of [
    ["reset-password", "PasswordResetForm", "password-reset-form"],
    ["forgot-password", "PasswordRecoveryRequest", "password-recovery-request"],
  ]) {
    const page = await moduleAt(`src/app/auth/${path}/page.tsx`, {
      "react/jsx-runtime": jsx,
      [`@/components/admin/${componentPath}`]: { [exportName]: () => null },
    });
    assert.equal(page.metadata.robots.index, false);
    assert.equal(page.metadata.referrer, "no-referrer");
  }
});

function findElement(element, type) {
  if (!element || typeof element !== "object") return null;
  if (element.type === type) return element;
  for (const child of [element.props?.children].flat(Infinity)) {
    const found = findElement(child, type);
    if (found) return found;
  }
  return null;
}

test("reset requests use a same-origin fixed path and suppress duplicate submissions", async () => {
  const requests = [], states = [];
  let resolveSend;
  const { PasswordRecoveryRequest } = await moduleAt("src/components/admin/password-recovery-request.tsx", {
    "react/jsx-runtime": jsx,
    "next/link": { default: props => jsx.jsx("a", props) },
    "react": { useState: initial => [initial, value => states.push(value)], useRef: value => ({ current: value }) },
    "@/lib/supabase/client": { createClient: () => ({ auth: { resetPasswordForEmail: (email, options) => {
      requests.push({ email, options }); return new Promise(resolve => { resolveSend = resolve; });
    } } }) },
    "@/lib/auth/password-recovery": helper,
  }, { window: { location: { origin: "https://app.example.test" } }, FormData: class {
    get() { return " owner@example.test "; }
  } });
  const form = findElement(PasswordRecoveryRequest(), "form");
  const event = { preventDefault() {}, currentTarget: {} };
  const pending = form.props.onSubmit(event);
  await form.props.onSubmit(event);
  assert.equal(requests.length, 1);
  assert.equal(requests[0].email, "owner@example.test");
  assert.equal(requests[0].options.redirectTo, "https://app.example.test/auth/reset-password");
  resolveSend({ error: null });
  await pending;
  assert.ok(states.includes(true));
});

test("callback secrets are removed before client creation and Strict Mode cannot exchange twice", async () => {
  let effect;
  const events = [];
  const states = [];
  const auth = fakeAuth();
  const location = { hash: "#access_token=fixture-access&refresh_token=fixture-refresh&type=recovery", search: "?next=https://untrusted.test" };
  const { PasswordResetForm } = await moduleAt("src/components/admin/password-reset-form.tsx", {
    "react/jsx-runtime": jsx,
    "next/link": { default: props => jsx.jsx("a", props) },
    "react": { useState: initial => [initial, value => states.push(value)], useRef: value => ({ current: value }), useEffect(fn) { effect = fn; } },
    "@/lib/supabase/client": { createClient() {
      events.push("createClient");
      assert.equal(location.hash, "");
      assert.equal(location.search, "");
      return { auth };
    } },
    "@/lib/auth/password-recovery": helper,
  }, { window: { location, history: { replaceState(_state, _title, url) {
    events.push("clearUrl");
    assert.equal(url, "/auth/reset-password");
    location.hash = ""; location.search = "";
  } } } });
  PasswordResetForm();
  const cleanup = effect();
  cleanup();
  effect();
  await new Promise(resolve => setImmediate(resolve));
  assert.deepEqual(events, ["clearUrl", "createClient"]);
  assert.deepEqual(auth.calls.map(c => c[0]), ["setSession", "getUser"]);
  assert.deepEqual(states, ["ready"]);
});
