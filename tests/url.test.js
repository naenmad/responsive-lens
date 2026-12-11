import test from "node:test";
import assert from "node:assert/strict";

import { normalizeUrl, hostOf, isLocalHost, prettyUrl } from "../extension/src/url.js";

test("normalizeUrl keeps explicit http and https URLs", () => {
  assert.equal(normalizeUrl("https://example.com"), "https://example.com/");
  assert.equal(normalizeUrl("http://example.com/a?b=1#c"), "http://example.com/a?b=1#c");
  assert.equal(normalizeUrl("HTTPS://Example.COM/Path"), "https://example.com/Path");
});

test("normalizeUrl adds https to bare domains", () => {
  assert.equal(normalizeUrl("example.com"), "https://example.com/");
  assert.equal(normalizeUrl("www.example.com/docs"), "https://www.example.com/docs");
  assert.equal(normalizeUrl("//example.com"), "https://example.com/");
});

test("normalizeUrl uses http for local development addresses", () => {
  assert.equal(normalizeUrl("localhost:3000"), "http://localhost:3000/");
  assert.equal(normalizeUrl("127.0.0.1:5173/app"), "http://127.0.0.1:5173/app");
  assert.equal(normalizeUrl("[::1]:8080"), "http://[::1]:8080/");
  assert.equal(normalizeUrl("my-machine.local:3000"), "http://my-machine.local:3000/");
  assert.equal(normalizeUrl("example.com:8080"), "http://example.com:8080/");
});

test("normalizeUrl rejects empty, malformed and non-web URLs", () => {
  for (const value of ["", "   ", null, undefined, 42, "javascript:alert(1)", "file:///etc/passwd", "data:text/html,hi", "https://"]) {
    assert.equal(normalizeUrl(value), null, `expected ${String(value)} to be rejected`);
  }
});

test("normalizeUrl trims surrounding whitespace", () => {
  assert.equal(normalizeUrl("  example.com/path  "), "https://example.com/path");
});

test("host and display helpers are defensive", () => {
  assert.equal(hostOf("https://sub.example.com/x"), "sub.example.com");
  assert.equal(hostOf("not a url"), "");
  assert.equal(isLocalHost("localhost"), true);
  assert.equal(isLocalHost("127.0.0.1"), true);
  assert.equal(isLocalHost("example.com"), false);
  assert.equal(prettyUrl("https://example.com/"), "example.com");
  assert.equal(prettyUrl("https://example.com/a?b=1"), "example.com/a?b=1");
});
