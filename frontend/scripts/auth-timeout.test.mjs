import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

// Load the real module with only Vite's build-time API origin substituted.
const source = (await readFile(new URL("../src/auth-api.js", import.meta.url), "utf8"))
  .replace("import.meta.env.VITE_API_BASE_URL", '"https://savdo.test"');
const { authApi } = await import("data:text/javascript," + encodeURIComponent(source));
Object.defineProperty(globalThis, "sessionStorage", { value: { getItem: () => null }, configurable: true });

const timeoutFetch = (signal) => new Promise((_, reject) => {
  if (signal.aborted) reject(signal.reason);
  else signal.addEventListener("abort", () => reject(signal.reason), { once: true });
});

test("auth fetches preserve success and stop instead of sending another request on timeout", async (t) => {
  const originalSetTimeout = globalThis.setTimeout;
  t.mock.method(globalThis, "setTimeout", (callback, ms, ...args) =>
    originalSetTimeout(callback, ms === 20000 ? 20 : ms, ...args));
  let calls = 0;
  t.mock.method(globalThis, "fetch", async (url, options) => {
    calls++;
    if (url.endsWith("/google/nonce")) return new Response('{"nonce":"fixture"}');
    if (url.endsWith("/telegram/nonce")) return { ok: true, json: () => timeoutFetch(options.signal) };
    return timeoutFetch(options.signal);
  });
  assert.deepEqual(await authApi.googleNonce(), { nonce: "fixture" });
  await assert.rejects(authApi.telegramNonce(), { code: "request_timeout" });
  await assert.rejects(authApi.submit("register", { email: "fixture@example.test" }),
    (error) => error.code === "request_timeout" && error.message.includes("emailingizni tekshiring"));
  assert.equal(calls, 3);
});

test("ordinary backend validation remains distinct from a timeout", async (t) => {
  t.mock.method(globalThis, "fetch", async () => new Response(
    '{"message":"Sinov xatosi","code":"fixture_error"}', { status: 422 }
  ));
  await assert.rejects(authApi.submit("login", {}), { status: 422, code: "fixture_error", message: "Sinov xatosi" });
});

test("unexpected HTML and malformed success data do not acknowledge sign-in or registration", async (t) => {
  let calls = 0;
  t.mock.method(globalThis, "fetch", async () => {
    calls++;
    return calls <= 2
      ? new Response("<html>Service starting</html>", { headers: { "Content-Type": "text/html" } })
      : Response.json({ token: "incomplete" });
  });
  for (const path of ["login", "register", "login", "register"]) {
    await assert.rejects(authApi.submit(path, {}), { code: "unexpected_response", status: 200 });
  }
  assert.equal(calls, 4);
});

test("JSON 202 still acknowledges a registration request", async (t) => {
  t.mock.method(globalThis, "fetch", async () =>
    Response.json({ message: "Emailingizni tekshiring." }, { status: 202 }));
  assert.deepEqual(await authApi.submit("register", {}), { message: "Emailingizni tekshiring." });
});

test("plans works without AbortSignal helpers and caller cancellation is not a timeout", async (t) => {
  t.mock.method(AbortSignal, "timeout", () => { throw new Error("Unsupported"); });
  t.mock.method(AbortSignal, "any", () => { throw new Error("Unsupported"); });
  t.mock.method(sessionStorage, "getItem", () => "synthetic-token");
  t.mock.method(globalThis, "fetch", async (_, { signal }) => signal.aborted
    ? timeoutFetch(signal)
    : Response.json({ plans: [] }));
  assert.deepEqual(await authApi.plans(new AbortController().signal), { plans: [] });
  const caller = new AbortController();
  caller.abort();
  await assert.rejects(authApi.plans(caller.signal), { name: "AbortError" });
});

test("JSON sign-in saves the session for all supported login methods", async (t) => {
  const saved = new Map();
  t.mock.method(sessionStorage, "getItem", (key) => saved.get(key) ?? null);
  t.mock.method(globalThis, "fetch", async () =>
    Response.json({ token: "test-only", telegram_verified: false }));
  sessionStorage.setItem = (key, value) => saved.set(key, value);
  try {
    for (const signIn of [
      () => authApi.submit("login", {}),
      () => authApi.submit("telegram/login", {}),
      () => authApi.googleLogin("credential", "nonce"),
    ]) {
      saved.clear();
      assert.equal((await signIn()).telegram_verified, false);
      assert.equal(saved.get("sellway_access_token"), "test-only");
    }
  } finally { delete sessionStorage.setItem; }
});
