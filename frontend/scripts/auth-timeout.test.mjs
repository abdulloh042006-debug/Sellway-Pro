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
  t.mock.method(AbortSignal, "timeout", () => {
    const c = new AbortController();
    setTimeout(() => c.abort(new DOMException("Timed out", "TimeoutError")), 20);
    return c.signal;
  });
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
