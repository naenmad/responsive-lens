import test from "node:test";
import assert from "node:assert/strict";

import { DEFAULT_SETTINGS, sanitizeSettings } from "../extension/src/storage.js";

test("missing or broken settings fall back to defaults", () => {
  for (const value of [null, undefined, "", 42]) {
    const settings = sanitizeSettings(value);
    assert.equal(settings.url, "");
    assert.equal(settings.devices.length, DEFAULT_SETTINGS.devices.length);
    assert.equal(settings.sync, true);
    assert.equal(settings.zoomMode, "fit");
    assert.equal(settings.sidebarCollapsed, false);
  }
});

test("only known devices survive sanitizing", () => {
  const settings = sanitizeSettings({
    devices: [
      { id: "iphone-15-pro", orientation: "landscape" },
      { id: "not-real", orientation: "portrait" },
      { id: "custom-1", orientation: "portrait" }
    ],
    customDevices: [{ id: "custom-1", name: "Desk", width: 1200, height: 800 }]
  });
  assert.deepEqual(settings.devices, [
    { id: "iphone-15-pro", orientation: "landscape" },
    { id: "custom-1", orientation: "portrait" }
  ]);
  assert.equal(settings.customDevices.length, 1);
  assert.equal(settings.customDevices[0].kind, "custom");
});

test("custom devices are validated and clamped", () => {
  const settings = sanitizeSettings({
    customDevices: [
      { id: "ok", name: "Ok", width: 800, height: 600 },
      { id: "too-small", name: "Small", width: 10, height: 10 },
      { id: "too-big", name: "Big", width: 10000, height: 10000 },
      { id: "broken", name: "Broken", width: "x", height: 600 }
    ],
    devices: [
      { id: "too-small", orientation: "portrait" },
      { id: "ok", orientation: "portrait" }
    ]
  });
  assert.deepEqual(settings.customDevices.map((device) => device.id), ["ok"]);
  assert.deepEqual(settings.devices.map((entry) => entry.id), ["ok"]);
});

test("zoom and URL are sanitized", () => {
  assert.equal(sanitizeSettings({ zoom: 99 }).zoom, 1.5);
  assert.equal(sanitizeSettings({ zoom: 0.01 }).zoom, 0.2);
  assert.equal(sanitizeSettings({ zoom: 0.8 }).zoom, 0.8);
  assert.equal(sanitizeSettings({ zoomMode: "manual" }).zoomMode, "manual");
  assert.equal(sanitizeSettings({ zoomMode: "weird" }).zoomMode, "fit");
  assert.equal(sanitizeSettings({ url: "javascript:alert(1)" }).url, "");
  assert.equal(sanitizeSettings({ url: "https://example.com" }).url, "https://example.com");
});

test("sidebar collapse is a boolean and defaults to expanded", () => {
  assert.equal(sanitizeSettings({}).sidebarCollapsed, false);
  assert.equal(sanitizeSettings({ sidebarCollapsed: true }).sidebarCollapsed, true);
  assert.equal(sanitizeSettings({ sidebarCollapsed: "yes" }).sidebarCollapsed, false);
});

test("bare mode is a boolean and defaults to showing device chrome", () => {
  assert.equal(sanitizeSettings({}).bare, false);
  assert.equal(sanitizeSettings({ bare: true }).bare, true);
  assert.equal(sanitizeSettings({ bare: 1 }).bare, false);
  assert.equal(sanitizeSettings({ bare: null }).bare, false);
  // Defaults never leak a truthy value when settings are missing entirely.
  assert.equal(sanitizeSettings(null).bare, false);
});

test("sanitizeSettings does not mutate its input", () => {
  const raw = { devices: [{ id: "iphone-15-pro", orientation: "landscape" }], zoom: 0.9 };
  const copy = JSON.parse(JSON.stringify(raw));
  sanitizeSettings(raw);
  assert.deepEqual(raw, copy);
});
