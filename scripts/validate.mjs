import assert from "node:assert/strict";
import { readFile, access } from "node:fs/promises";
import path from "node:path";
import process from "node:process";

const root = path.resolve(import.meta.dirname, "..");
const extension = path.join(root, "extension");
const manifestPath = path.join(extension, "manifest.json");

const manifest = JSON.parse(await readFile(manifestPath, "utf8"));
const pkg = JSON.parse(await readFile(path.join(root, "package.json"), "utf8"));

assert.equal(manifest.manifest_version, 3, "manifest_version must be 3");
assert.ok(manifest.name && manifest.description, "name and description are required");
assert.equal(manifest.version, pkg.version, "manifest and package versions must match");
assert.ok(manifest.background && manifest.background.service_worker, "a service worker is required");
assert.ok(Array.isArray(manifest.permissions), "permissions must be an array");
assert.ok(manifest.permissions.includes("declarativeNetRequest"), "declarativeNetRequest is required");
assert.ok(manifest.permissions.includes("contextMenus"), "contextMenus is required for the right-click entry");
assert.ok(Array.isArray(manifest.host_permissions), "host_permissions must be an array");
assert.ok(manifest.host_permissions.some((value) => value === "http://*/*"), "http host permission");
assert.ok(manifest.host_permissions.some((value) => value === "https://*/*"), "https host permission");

async function exists(relative) {
  await access(path.join(extension, relative));
}

const referencedFiles = [
  manifest.background.service_worker,
  ...Object.values(manifest.icons || {}),
  ...Object.values((manifest.action && manifest.action.default_icon) || {}),
  ...(manifest.content_scripts || []).flatMap((script) => script.js || [])
];
for (const relative of referencedFiles) {
  assert.ok(relative, "empty file reference in manifest");
  await exists(relative);
}

for (const [size, relative] of Object.entries(manifest.icons || {})) {
  const buffer = await readFile(path.join(extension, relative));
  assert.equal(buffer.subarray(1, 4).toString(), "PNG", `${relative} is not a PNG`);
  assert.equal(buffer.readUInt32BE(16), Number(size), `${relative} width should be ${size}`);
  assert.equal(buffer.readUInt32BE(20), Number(size), `${relative} height should be ${size}`);
}

const viewer = await readFile(path.join(extension, "viewer.html"), "utf8");
assert.ok(viewer.includes('type="module"'), "viewer should load its script as a module");
assert.ok(!/<script(?![^>]*\bsrc=)[^>]*>[\s\S]*?\S[\s\S]*?<\/script>/i.test(viewer.replace(/<script[^>]*type="module"[^>]*src=[^>]*><\/script>/gi, "")), "extension pages should not use inline scripts");

assert.equal(manifest.content_scripts[0].all_frames, true, "scroll sync needs content scripts in all frames");

console.log(`Validated ${manifest.name} v${manifest.version}`);
console.log(`  ${referencedFiles.length} referenced files`);
console.log(`  ${Object.keys(manifest.icons).length} icon sizes`);
