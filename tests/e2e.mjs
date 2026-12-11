import assert from "node:assert/strict";
import http from "node:http";
import { readFile, mkdtemp, rm, stat } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import process from "node:process";
import { chromium } from "playwright";

const root = path.resolve(import.meta.dirname, "..");
const extensionPath = path.join(root, "extension");
const demoPath = path.join(root, "demo");
const shouldScreenshot = process.argv.includes("--screenshot");
const mime = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".ico": "image/x-icon"
};

function startServer({ frameHeaders = false } = {}) {
  const server = http.createServer(async (request, response) => {
    try {
      const parsed = new URL(request.url, "http://127.0.0.1");
      let relative = decodeURIComponent(parsed.pathname);
      if (relative.endsWith("/")) relative += "index.html";
      const file = path.join(demoPath, path.normalize(relative).replace(/^(\.\.[/\\])+/, ""));
      if (!file.startsWith(demoPath)) throw new Error("outside root");
      const info = await stat(file);
      if (!info.isFile()) throw new Error("not a file");
      const body = await readFile(file);
      response.writeHead(200, {
        "content-type": mime[path.extname(file)] || "application/octet-stream",
        "cache-control": "no-store",
        ...(frameHeaders
          ? {
              "x-frame-options": "DENY",
              "content-security-policy": "frame-ancestors 'none'"
            }
          : {})
      });
      response.end(body);
    } catch {
      response.writeHead(404, { "content-type": "text/plain" });
      response.end("not found");
    }
  });
  return new Promise((resolve) => {
    server.listen(0, "127.0.0.1", () => {
      const { port } = server.address();
      resolve({
        url: `http://127.0.0.1:${port}/`,
        close: () => new Promise((done) => server.close(done))
      });
    });
  });
}

async function waitFor(predicate, timeout = 15000) {
  const started = Date.now();
  while (Date.now() - started < timeout) {
    if (await predicate()) return;
    await new Promise((resolve) => setTimeout(resolve, 120));
  }
  throw new Error("Timed out waiting for condition");
}

const demoServer = await startServer();
const framedServer = await startServer({ frameHeaders: true });
const profile = await mkdtemp(path.join(os.tmpdir(), "responsive-lens-e2e-"));
let context;

try {
  context = await chromium.launchPersistentContext(profile, {
    headless: false,
    viewport: { width: 2400, height: 1100 },
    args: [
      `--disable-extensions-except=${extensionPath}`,
      `--load-extension=${extensionPath}`,
      "--force-device-scale-factor=1"
    ]
  });

  let worker = context.serviceWorkers()[0];
  if (!worker) worker = await context.waitForEvent("serviceworker", { timeout: 15000 });
  const extensionId = new URL(worker.url()).host;
  const page = await context.newPage();
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));

  await page.goto(`chrome-extension://${extensionId}/viewer.html?url=${encodeURIComponent(demoServer.url)}`);
  await page.waitForSelector(".device.is-loaded", { timeout: 15000 });
  await page.waitForTimeout(1200);

  const devices = await page.locator(".device").count();
  assert.equal(devices, 3, "three default viewports should render");
  assert.equal(await page.locator(".device.is-loaded").count(), 3, "all viewports should load");
  const iphone = page.locator('.device[data-device-id="iphone-15-pro"]');
  assert.equal(await iphone.locator(".status-bar").count(), 1, "the iPhone shows a status bar");
  assert.equal(await iphone.locator(".safari-top").count(), 1, "the iPhone shows a Safari address bar");
  assert.equal(await iphone.locator(".safari-bottom").count(), 1, "the iPhone shows a Safari toolbar");
  const ipad = page.locator('.device[data-device-id="ipad-air"]');
  assert.equal(await ipad.locator(".status-bar").count(), 1, "the iPad shows a status bar");
  assert.equal(await ipad.locator(".tablet-toolbar").count(), 1, "the iPad shows a Safari tablet toolbar");
  const macbook = page.locator('.device[data-device-id="macbook-air-13"]');
  assert.equal(await macbook.locator(".mac-bar").count(), 1, "the MacBook shows macOS window chrome");
  assert.ok(
    await page.locator('.device [aria-label^="Save a screenshot"]').count() === 3,
    "every viewport offers a screenshot button"
  );

  // Bare mode strips the device shells so the page fills the exact device size.
  await page.locator("#bare-toggle").click();
  await page.waitForSelector('.device .device-frame.shell--bare', { timeout: 10000 });
  await page.waitForTimeout(2500);
  assert.equal(await page.locator("#bare-toggle").getAttribute("aria-checked"), "true", "bare mode toggles on");
  await page.waitForSelector(".device.is-loaded", { timeout: 15000 });
  assert.equal(await page.locator(".device.is-loaded").count(), 3, "frames survive the re-render");
  assert.equal(
    await page.locator(".device .status-bar, .device .safari-top, .device .safari-bottom, .device .tablet-toolbar, .device .mac-bar").count(),
    0,
    "bare mode removes every device chrome element"
  );
  assert.equal(
    await page.locator('.device[data-device-id="iphone-15-pro"] .device-frame.shell--bare').count(),
    1,
    "frames switch to the bare shell"
  );
  await page.locator("#bare-toggle").click();
  await page.waitForSelector('.device .device-frame.shell--phone', { timeout: 10000 });
  await page.waitForTimeout(2500);
  assert.equal(await page.locator("#bare-toggle").getAttribute("aria-checked"), "false", "bare mode toggles off");
  await page.waitForSelector('.device[data-device-id="iphone-15-pro"] .status-bar', { timeout: 10000 });
  assert.equal(
    await page.locator('.device[data-device-id="iphone-15-pro"] .status-bar').count(),
    1,
    "device chrome comes back"
  );

  const prepared = await page.evaluate(
    (url) => chrome.runtime.sendMessage({ type: "viewer:prepare", url }),
    demoServer.url
  );
  assert.equal(prepared.scope, "tab", "framing rules should be scoped to the preview tab");
  const sessionRules = await page.evaluate(() => chrome.declarativeNetRequest.getSessionRules());
  assert.ok(
    sessionRules.some((rule) => Array.isArray(rule.condition.tabIds)),
    "at least one session rule should carry a tab id"
  );

  assert.equal(await page.locator(".sidebar").isVisible(), true, "sidebar starts expanded");
  // The hide control lives inside the sidebar, next to the Devices title.
  assert.equal(await page.locator(".sidebar #toggle-sidebar").count(), 1, "sidebar owns its hide button");
  await page.locator(".sidebar #toggle-sidebar").click();
  await page.waitForTimeout(200);
  assert.equal(await page.locator(".sidebar").isVisible(), false, "sidebar collapses");
  // Once collapsed the in-sidebar button is gone, so a floating button reopens it.
  assert.equal(await page.locator("#reveal-sidebar").isVisible(), true, "reveal button appears");
  await page.locator("#reveal-sidebar").click();
  await page.waitForTimeout(200);
  assert.equal(await page.locator(".sidebar").isVisible(), true, "sidebar expands again");
  assert.equal(await page.locator("#reveal-sidebar").isVisible(), false, "reveal button hides");

  const demoFrames = page.frames().filter((frame) => frame !== page.mainFrame() && frame.url().startsWith(demoServer.url));
  assert.equal(demoFrames.length, 3, "three preview frames");
  const sizes = [];
  for (const frame of demoFrames) {
    sizes.push(await frame.evaluate(() => ({ width: innerWidth, height: innerHeight })));
  }
  assert.deepEqual(sizes.map((size) => size.width), [393, 820, 1280], "frames use the expected CSS widths");

  // Sync scroll follows content, not page percentage. The frames reflow (the
  // demo is a 3-column grid that becomes a single column), so identical ratios
  // would actually mean *different* content. Assert the thing that matters:
  // after scrolling the narrowest frame, every frame still shows the same
  // anchor element near the top.
  await demoFrames[0].evaluate(() => window.scrollTo(0, 900));
  await page.waitForTimeout(1400);

  const readAnchor = async (frame) =>
    frame.evaluate(() => {
      // Pick the block covering the upper quarter of the viewport, found from
      // geometry rather than elementFromPoint (which misses between elements).
      const probe = Math.min(innerHeight * 0.25, 200);
      let best = null;
      let bestArea = 0;
      for (const el of document.body.querySelectorAll("section, footer, header, li, .card, p, h1, h2")) {
        const rect = el.getBoundingClientRect();
        if (rect.height < 4 || rect.width < 4) continue;
        if (rect.top > probe || rect.bottom < 0) continue;
        const area = rect.width * rect.height;
        if (area >= bestArea) {
          best = el;
          bestArea = area;
        }
      }
      if (!best) return null;
      const section = best.closest("section, footer, header");
      return `${section?.id || ""}|${(best.textContent || "").trim().replace(/\s+/g, " ").slice(0, 24)}`;
    });

  const anchors = [];
  for (const frame of demoFrames) anchors.push(await readAnchor(frame));
  for (const anchor of anchors.slice(1)) {
    assert.equal(anchor, anchors[0], `frames should show the same content (${anchor} vs ${anchors[0]})`);
  }

  const scrolledY = await demoFrames[0].evaluate(() => Math.round(window.scrollY));
  assert.ok(scrolledY > 100, "source frame actually scrolled");

  await page.locator(".device").first().hover();
  await page.locator(".device").first().locator('[aria-label^="Rotate"]').click();
  await page.waitForTimeout(300);
  assert.match(await page.locator(".device").first().getAttribute("class"), /is-landscape/);
  assert.equal(await page.locator(".device").first().locator(".device-size").textContent(), "852 × 393");

  await page.locator("#add-custom").click();
  await page.locator("#custom-name").fill("E2E Device");
  await page.locator("#custom-width").fill("1024");
  await page.locator("#custom-height").fill("700");
  await page.locator("#custom-form button[type=submit]").click();
  await page.waitForTimeout(500);
  assert.equal(await page.locator(".device").count(), 4, "custom viewport is added");
  assert.equal(await page.locator(".preset-name", { hasText: "E2E Device" }).count(), 1);

  await page.evaluate(() => chrome.storage.local.clear());
  await page.goto(`chrome-extension://${extensionId}/viewer.html?url=${encodeURIComponent(framedServer.url)}`);
  await page.waitForSelector(".device.is-loaded", { timeout: 15000 });
  await page.waitForTimeout(1200);
  const framedFrames = page.frames().filter((frame) => frame !== page.mainFrame() && frame.url().startsWith(framedServer.url));
  assert.equal(framedFrames.length, 3, "sites that send X-Frame-Options should still be framed");
  const text = await framedFrames[0].evaluate(() => document.body.innerText);
  assert.match(text, /Make room for the work/, "blocked page content is actually visible");

  await page.goto(`chrome-extension://${extensionId}/viewer.html?url=${encodeURIComponent("http://127.0.0.1:1/")}`);
  await page.waitForSelector(".device.is-loaded", { timeout: 15000 });
  await page.waitForTimeout(4200);
  assert.equal(await page.locator(".frame-blocked:not([hidden])").count(), 3, "unreachable frames show the blocked overlay");
  assert.equal(await page.locator("#frame-notice").evaluate((node) => node.hidden), false, "blocked frames show the notice");

  assert.deepEqual(errors, [], "no page errors");

  if (shouldScreenshot) {
    await page.setViewportSize({ width: 2800, height: 1150 });
    await page.goto(`chrome-extension://${extensionId}/viewer.html?url=${encodeURIComponent(demoServer.url)}`);
    await page.waitForSelector(".device.is-loaded", { timeout: 15000 });
    await page.waitForTimeout(1800);
    await page.screenshot({ path: path.join(root, "docs", "screenshot.png") });
  }

  console.log("E2E passed");
  console.log(`  extension: ${extensionId}`);
  console.log(`  viewport widths: ${sizes.map((size) => size.width).join(", ")}`);
  console.log(`  sync anchors: ${anchors.map((anchor) => anchor ?? "(none)").join("  |  ")}`);
  console.log("  frame headers: relaxed inside the preview tab");
} finally {
  if (context) await context.close();
  await demoServer.close();
  await framedServer.close();
  await rm(profile, { recursive: true, force: true });
}
