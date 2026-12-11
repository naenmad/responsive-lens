import test from "node:test";
import assert from "node:assert/strict";

import {
  ALL_DEVICES,
  DEFAULT_DEVICE_IDS,
  DEVICE_GROUPS,
  metricsFor,
  orientedSize,
  resolveDevice,
  shellFor
} from "../extension/src/devices.js";

test("device presets have unique ids and valid dimensions", () => {
  const ids = new Set();
  for (const device of ALL_DEVICES) {
    assert.match(device.id, /^[a-z0-9-]+$/);
    assert.ok(!ids.has(device.id), `duplicate id ${device.id}`);
    ids.add(device.id);
    assert.ok(device.name.length > 0, `${device.id} has no name`);
    assert.ok(Number.isFinite(device.width) && device.width >= 120, `${device.id} width`);
    assert.ok(Number.isFinite(device.height) && device.height >= 120, `${device.id} height`);
    assert.ok(["phone", "tablet", "laptop", "desktop"].includes(device.kind), `${device.id} kind`);
  }
});

test("default devices exist", () => {
  for (const id of DEFAULT_DEVICE_IDS) {
    assert.ok(resolveDevice(id), `missing default device ${id}`);
  }
});

test("groups are non-empty and contain their devices", () => {
  for (const group of DEVICE_GROUPS) {
    assert.ok(group.devices.length > 0, `${group.id} is empty`);
  }
});

test("orientation swaps width and height", () => {
  const device = { width: 393, height: 852 };
  assert.deepEqual(orientedSize(device, "portrait"), { width: 393, height: 852, orientation: "portrait" });
  assert.deepEqual(orientedSize(device, "landscape"), { width: 852, height: 393, orientation: "landscape" });
});

test("shell metrics match the device kind and custom fallback", () => {
  assert.equal(shellFor({ kind: "phone" }), "phone");
  assert.equal(shellFor({ kind: "custom" }), "custom");
  assert.equal(shellFor({ kind: "unknown" }), "custom");
  assert.equal(metricsFor({ kind: "phone" }).pad, 12);
  assert.equal(metricsFor({ kind: "tablet" }).pad, 16);
  assert.equal(metricsFor({ kind: "laptop" }).chrome, 34);
  assert.equal(metricsFor({ kind: "custom" }).chrome, 34);
});

test("custom devices can be resolved alongside presets", () => {
  const custom = { id: "custom-1", name: "Test", width: 500, height: 400, kind: "custom" };
  assert.equal(resolveDevice("custom-1", [custom]), custom);
  assert.equal(resolveDevice("nope", [custom]), null);
});
