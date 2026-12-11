import {
  DEVICE_GROUPS,
  chromeFor,
  metricsFor,
  orientedSize,
  resolveDevice,
  shellFor
} from "./devices.js";
import { loadSettings, saveSettings } from "./storage.js";
import { hostOf, prettyUrl, normalizeUrl } from "./url.js";

const SYNC_NS = "__RESPONSIVE_LENS_V1__";
const MIN_ZOOM = 0.2;
const MAX_ZOOM = 1.5;
const FIT_CHROME = 110;

const $ = (selector) => document.querySelector(selector);
const urlForm = $("#url-form");
const urlInput = $("#url-input");
const useCurrent = $("#use-current");
const reloadButton = $("#reload");
const aboutButton = $("#about");
const deviceList = $("#device-list");
const deviceFilter = $("#device-filter");
const addCustom = $("#add-custom");
const rotateAll = $("#rotate-all");
const clearAll = $("#clear-all");
const selectedCount = $("#selected-count");
const viewportCount = $("#viewport-count");
const statusText = $("#status-text");
const syncToggle = $("#sync-toggle");
const zoomOut = $("#zoom-out");
const zoomFit = $("#zoom-fit");
const zoomIn = $("#zoom-in");
const canvas = $("#canvas");
const frames = $("#frames");
const empty = $("#empty");
const emptyTitle = $("#empty-title");
const emptyCopy = $("#empty-copy");
const frameNotice = $("#frame-notice");
const noticeText = $("#notice-text");
const dismissNotice = $("#dismiss-notice");
const toast = $("#toast");
const customDialog = $("#custom-dialog");
const customForm = $("#custom-form");
const customName = $("#custom-name");
const customWidth = $("#custom-width");
const customHeight = $("#custom-height");
const aboutDialog = $("#about-dialog");
const workspace = $(".workspace");
const sidebarToggle = $("#toggle-sidebar");
const revealSidebar = $("#reveal-sidebar");
const bareToggle = $("#bare-toggle");
const versionLabel = $(".version");

const state = {
  settings: null,
  filter: "",
  saveTimer: 0,
  statusTimer: 0,
  toastTimer: 0,
  suppressScrollUntil: 0,
  lastFitScale: 1,
  noticeDismissed: false,
  blockTimers: new Map()
};

function el(tag, attributes = {}, ...children) {
  const node = document.createElement(tag);
  for (const [key, value] of Object.entries(attributes)) {
    if (value === undefined || value === null || value === false) continue;
    if (key === "class") node.className = value;
    else if (key === "text") node.textContent = value;
    else if (key === "html") node.innerHTML = value;
    else if (key.startsWith("on") && typeof value === "function") {
      node.addEventListener(key.slice(2).toLowerCase(), value);
    } else {
      node.setAttribute(key, value === true ? "" : String(value));
    }
  }
  for (const child of children) {
    if (child === null || child === undefined) continue;
    node.append(child instanceof Node ? child : document.createTextNode(String(child)));
  }
  return node;
}

function icon(name) {
  return `<svg aria-hidden="true"><use href="#${name}"/></svg>`;
}

function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value));
}

function findArticle(deviceId) {
  return [...frames.querySelectorAll(".device")].find((node) => node.dataset.deviceId === deviceId) || null;
}

function scheduleSave() {
  clearTimeout(state.saveTimer);
  state.saveTimer = window.setTimeout(() => saveSettings(state.settings), 220);
}

function showToast(message, tone = "normal") {
  clearTimeout(state.toastTimer);
  toast.textContent = message;
  toast.classList.toggle("is-error", tone === "error");
  toast.classList.add("is-visible");
  state.toastTimer = window.setTimeout(() => {
    toast.classList.remove("is-visible");
  }, 3200);
}

function setStatus(text) {
  statusText.textContent = text;
}

function showFrameNotice(kind, host = "") {
  if (state.noticeDismissed) return;
  if (kind === "blocked") {
    noticeText.textContent = "This site sends X-Frame-Options or frame-ancestors, which this browser enforces inside iframes and no extension can override. Use the open-in-window button on a viewport to preview it.";
  } else if (kind === "host") {
    noticeText.textContent = `This browser cannot scope the framing rule to one tab. The rule applies only to ${host || "this site"} and is removed when this preview tab closes.`;
  } else {
    noticeText.textContent = "This browser could not relax frame headers. Sites that refuse to be embedded may stay blank. Use the pop-out button on a viewport.";
  }
  frameNotice.hidden = false;
}

function sendMessage(payload) {
  return new Promise((resolve) => {
    if (typeof chrome === "undefined" || !chrome.runtime || typeof chrome.runtime.sendMessage !== "function") {
      resolve(null);
      return;
    }
    let settled = false;
    const timer = window.setTimeout(() => {
      if (settled) return;
      settled = true;
      resolve(null);
    }, 3200);
    try {
      chrome.runtime.sendMessage(payload, (response) => {
        if (chrome.runtime.lastError) {
          // Reading lastError clears it; a missing background is not fatal.
        }
        if (settled) return;
        settled = true;
        window.clearTimeout(timer);
        resolve(response === undefined ? null : response);
      });
    } catch {
      if (!settled) {
        settled = true;
        window.clearTimeout(timer);
        resolve(null);
      }
    }
  });
}

async function init() {
  state.settings = await loadSettings();
  if (versionLabel && typeof chrome !== "undefined" && chrome.runtime && chrome.runtime.getManifest) {
    try {
      versionLabel.textContent = chrome.runtime.getManifest().version;
    } catch {
      // Leave the static version when the manifest is unavailable.
    }
  }
  bindEvents();
  renderSidebar();
  updateChrome();
  updateEmptyState();

  const params = new URLSearchParams(window.location.search);
  const fromQuery = normalizeUrl(params.get("url") || "");
  const fromStorage = normalizeUrl(state.settings.url);
  let initial = fromQuery || fromStorage;

  if (!initial) {
    const current = await currentTabUrl();
    initial = normalizeUrl(current);
  }

  if (initial) {
    urlInput.value = initial;
    await loadUrl(initial, { history: !fromQuery });
  } else {
    updateCounts();
    setStatus("Ready");
  }
}

function bindEvents() {
  urlForm.addEventListener("submit", (event) => {
    event.preventDefault();
    loadUrl(urlInput.value);
  });

  urlInput.addEventListener("input", () => {
    urlForm.classList.remove("is-invalid");
    urlInput.removeAttribute("aria-invalid");
  });

  useCurrent.addEventListener("click", async () => {
    const url = normalizeUrl(await currentTabUrl());
    if (!url) {
      showToast("No other web page found in this window.", "error");
      return;
    }
    urlInput.value = url;
    loadUrl(url);
  });

  reloadButton.addEventListener("click", () => {
    if (!state.settings.url) {
      urlInput.focus();
      return;
    }
    loadUrl(state.settings.url);
  });

  aboutButton.addEventListener("click", () => aboutDialog.showModal());

  sidebarToggle.addEventListener("click", () => {
    state.settings.sidebarCollapsed = !state.settings.sidebarCollapsed;
    applySidebarChrome();
    scheduleSave();
    window.requestAnimationFrame(applyScales);
  });

  revealSidebar.addEventListener("click", () => {
    state.settings.sidebarCollapsed = false;
    applySidebarChrome();
    scheduleSave();
    window.requestAnimationFrame(applyScales);
  });

  bareToggle.addEventListener("click", () => {
    state.settings.bare = !state.settings.bare;
    // Shells are built per frame, so the frames have to be rebuilt. Reuse the
    // same URL and entries; only the chrome around the iframes changes.
    rerenderFrames();
    updateChrome();
    scheduleSave();
    showToast(state.settings.bare ? "Bare mode: device chrome hidden." : "Device chrome shown.");
  });

  addCustom.addEventListener("click", () => {
    customName.value = "";
    customWidth.value = "800";
    customHeight.value = "600";
    customDialog.showModal();
    window.setTimeout(() => customName.focus(), 30);
  });

  deviceList.addEventListener("click", (event) => {
    const remove = event.target.closest("[data-delete-device]");
    if (remove) {
      deleteCustomDevice(remove.dataset.deleteDevice);
      return;
    }
    const preset = event.target.closest("[data-device-id]");
    if (preset) toggleDevice(preset.dataset.deviceId);
  });

  deviceFilter.addEventListener("input", () => {
    state.filter = deviceFilter.value;
    renderSidebar();
  });

  rotateAll.addEventListener("click", () => {
    if (!state.settings.devices.length) return;
    for (const entry of state.settings.devices) {
      entry.orientation = entry.orientation === "landscape" ? "portrait" : "landscape";
      const article = findArticle(entry.id);
      const device = resolveDevice(entry.id, state.settings.customDevices);
      if (article && device) updateFrame(article, device, entry);
    }
    scheduleSave();
    applyScales();
  });

  clearAll.addEventListener("click", () => {
    if (!state.settings.devices.length) return;
    state.settings.devices = [];
    frames.replaceChildren();
    scheduleSave();
    renderSidebar();
    updateChrome();
    updateCounts();
    updateEmptyState();
    applyScales();
    showToast("All viewports removed.");
  });

  syncToggle.addEventListener("click", () => {
    state.settings.sync = !state.settings.sync;
    scheduleSave();
    updateSyncChrome();
    broadcastSyncToFrames(state.settings.sync ? "enable" : "disable");
  });

  zoomOut.addEventListener("click", () => stepZoom(-0.05));
  zoomIn.addEventListener("click", () => stepZoom(0.05));
  zoomFit.addEventListener("click", () => {
    state.settings.zoomMode = "fit";
    scheduleSave();
    updateZoomChrome();
    applyScales();
  });

  dismissNotice.addEventListener("click", () => {
    state.noticeDismissed = true;
    frameNotice.hidden = true;
  });

  customForm.addEventListener("submit", (event) => {
    event.preventDefault();
    addCustomDevice();
  });

  for (const close of document.querySelectorAll("[data-close-dialog]")) {
    close.addEventListener("click", () => close.closest("dialog").close());
  }

  for (const dialog of document.querySelectorAll("dialog")) {
    dialog.addEventListener("click", (event) => {
      if (event.target === dialog) dialog.close();
    });
  }

  window.addEventListener("message", onFrameScroll);
  window.addEventListener("resize", () => window.requestAnimationFrame(applyScales));
  new ResizeObserver(() => window.requestAnimationFrame(applyScales)).observe(canvas);

  document.addEventListener("keydown", onKeyDown);

  if (typeof chrome !== "undefined" && chrome.runtime && chrome.runtime.onMessage) {
    chrome.runtime.onMessage.addListener((message) => {
      if (message && message.type === "viewer:load" && message.url) {
        urlInput.value = message.url;
        loadUrl(message.url);
      }
    });
  }
}

async function currentTabUrl() {
  const response = await sendMessage({ type: "viewer:currentTabUrl" });
  return response && response.url ? response.url : "";
}

async function loadUrl(raw, options = {}) {
  const url = normalizeUrl(raw);
  if (!url) {
    urlForm.classList.add("is-invalid");
    urlInput.setAttribute("aria-invalid", "true");
    urlInput.focus();
    showToast("Enter a valid http:// or https:// URL.", "error");
    return;
  }

  urlForm.classList.remove("is-invalid");
  urlInput.removeAttribute("aria-invalid");
  urlInput.value = url;
  state.settings.url = url;

  if (options.history !== false) {
    try {
      history.replaceState(null, "", `?url=${encodeURIComponent(url)}`);
    } catch {
      // An extension page may refuse history updates in rare cases.
    }
  }

  document.title = `Responsive Lens — ${prettyUrl(url)}`;
  setStatus("Preparing preview…");

  const prepared = await sendMessage({ type: "viewer:prepare", url });
  if (prepared && prepared.ok === false) {
    showFrameNotice("fail");
  } else if (prepared && prepared.scope === "host") {
    showFrameNotice("host", hostOf(url));
  } else {
    frameNotice.hidden = true;
  }

  renderFrames();
  scheduleSave();
}

function renderFrames() {
  for (const timer of state.blockTimers.values()) window.clearTimeout(timer);
  state.blockTimers.clear();
  frames.replaceChildren();
  if (!state.settings.url) {
    updateCounts();
    updateEmptyState();
    setStatus("Ready");
    return;
  }

  for (const entry of state.settings.devices) {
    const device = resolveDevice(entry.id, state.settings.customDevices);
    if (device) appendFrame(entry, device);
  }

  updateCounts();
  updateEmptyState();
  updateChrome();
  applyScales();
  refreshStatus();
  armStatusTimeout();
}

function appendFrame(entry, device) {
  const dims = orientedSize(device, entry.orientation);
  const bare = !!state.settings.bare;
  const metrics = bare ? { shell: "bare", pad: 0 } : metricsFor(device);
  const chrome = bare ? { style: "bare", top: 0, bottom: 0 } : chromeFor(device);
  const shell = bare ? "bare" : shellFor(device);
  const topInset = chrome.top || 0;
  const bottomInset = chrome.bottom || 0;
  const screenHeight = dims.height - topInset - bottomInset;
  const outerWidth = dims.width + metrics.pad * 2;
  const outerHeight = dims.height + metrics.pad * 2;

  const article = el("article", {
    class: `device${entry.orientation === "landscape" ? " is-landscape" : ""}`,
    "data-device-id": device.id
  });

  const name = el("span", { class: "device-name", text: device.name });
  const size = el("span", {
    class: "device-size",
    text: `${dims.width} × ${dims.height}`
  });

  const rotate = el("button", {
    type: "button",
    class: "frame-btn",
    title: "Rotate viewport",
    "aria-label": `Rotate ${device.name}`,
    html: icon("i-rotate"),
    onclick: () => rotateFrame(device.id)
  });
  const popout = el("button", {
    type: "button",
    class: "frame-btn",
    title: "Open in its own window",
    "aria-label": `Open ${device.name} in its own window`,
    html: icon("i-external"),
    onclick: () => popoutFrame(device, entry)
  });
  const shot = el("button", {
    type: "button",
    class: "frame-btn",
    title: "Save a screenshot of this viewport",
    "aria-label": `Save a screenshot of ${device.name}`,
    html: icon("i-camera"),
    onclick: () => captureFrame(article, device, entry)
  });
  const remove = el("button", {
    type: "button",
    class: "frame-btn frame-btn--remove",
    title: "Remove viewport",
    "aria-label": `Remove ${device.name}`,
    html: icon("i-close"),
    onclick: () => removeDevice(device.id)
  });

  const head = el("div", { class: "device-head" },
    el("div", { class: "device-head-main" }, name, size),
    el("div", { class: "device-actions" }, shot, rotate, popout, remove)
  );

  const frame = el("div", {
    class: `device-frame shell--${shell} is-padded`
  });
  frame.style.setProperty("--w", `${dims.width}px`);
  frame.style.setProperty("--h", `${dims.height}px`);
  frame.style.setProperty("--screen-h", `${screenHeight}px`);
  frame.style.setProperty("--pad", `${metrics.pad}px`);
  frame.style.setProperty("--top-h", `${topInset}px`);
  frame.style.setProperty("--bottom-h", `${bottomInset}px`);
  frame.style.setProperty("--scale", "1");

  const screen = el("div", { class: `screen screen--${device.kind}` });
  const iframe = el("iframe", {
    title: `${device.name} — ${dims.width} × ${dims.height}`,
    src: state.settings.url,
    loading: "eager",
    allow: "fullscreen"
  });
  const blocked = el("div", { class: "frame-blocked", hidden: true },
    el("p", { text: "This site refuses to be embedded in this browser." }),
    el("button", {
      type: "button",
      class: "frame-blocked-btn",
      text: "Open in window",
      onclick: () => popoutFrame(device, entry)
    })
  );
  iframe.addEventListener("load", () => {
    article.classList.add("is-loaded");
    article.classList.remove("is-blocked");
    blocked.hidden = true;
    if (state.settings.sync) postToFrame(iframe, "enable");
    refreshStatus();
    // The content script posts "hello" only when the real page is in the frame.
    // A blocked page renders an error document instead, so silence means the
    // site refused to be framed. Turn the blank frame into an actionable card.
    const previous = state.blockTimers.get(article);
    if (previous) window.clearTimeout(previous);
    const timer = window.setTimeout(() => {
      state.blockTimers.delete(article);
      if (!article.isConnected || article.classList.contains("is-reachable")) return;
      article.classList.add("is-blocked");
      blocked.hidden = false;
      showFrameNotice("blocked");
    }, 3500);
    state.blockTimers.set(article, timer);
  });

  screen.append(iframe, blocked);

  const topChrome = bare ? null : buildTopChrome(device, chrome.style);
  const bottomChrome = bare ? null : buildBottomChrome(chrome.style);
  if (topChrome) frame.append(topChrome);
  frame.append(screen);
  if (bottomChrome) frame.append(bottomChrome);

  const scaler = el("div", { class: "device-scaler" }, frame);
  article.append(head, scaler);
  article._metrics = { outerWidth, outerHeight };
  frames.append(article);
}

// Browser chrome for each platform. It is carved out of the device height so
// the page is never covered and every shell keeps its real outer proportions.
function buildTopChrome(device, style) {
  const cutout = device.cutout
    ? el("span", { class: `cutout cutout--${device.cutout}` })
    : null;
  const top = (variant, ...parts) =>
    el("div", { class: `chrome-top chrome--${variant}`, "aria-hidden": "true" },
      ...[cutout, ...parts].filter(Boolean));

  if (style === "ios") return top("ios", statusBar("ios"), safariTopBar());
  if (style === "android") return top("android", statusBar("android"), androidToolbar());
  if (style === "ipados") return top("ipados", statusBar("ios"), tabletToolbar("ios"));
  if (style === "android-tablet") return top("android-tablet", statusBar("android"), tabletToolbar("android"));
  if (style === "macos") return top("macos", macWindowBar());
  return top("windows", windowsWindowBar());
}

function buildBottomChrome(style) {
  if (style === "ios") {
    return el("div", { class: "chrome-bottom chrome--ios", "aria-hidden": "true" },
      safariBottomBar(),
      el("span", { class: "home-bar" })
    );
  }
  if (style === "android") {
    return el("div", { class: "chrome-bottom chrome--android", "aria-hidden": "true" },
      el("span", { class: "gesture-bar" })
    );
  }
  return null;
}

function statusBar(variant) {
  return el("div", { class: `status-bar status-bar--${variant}`, "aria-hidden": "true" },
    el("span", { class: "status-time", text: "9:41" }),
    el("span", {
      class: "status-icons",
      html: `${icon("i-signal")}${icon("i-wifi")}${icon("i-battery")}`
    })
  );
}

function securePill(extraClass = "") {
  return el("span", { class: `safari-pill ${extraClass}`.trim() },
    el("span", { class: "safari-secure", html: icon("i-lock") }),
    el("span", { class: "safari-url", text: prettyUrl(state.settings.url) })
  );
}

function safariTopBar() {
  return el("div", { class: "safari-top", "aria-hidden": "true" }, securePill());
}

function safariBottomBar() {
  const button = (name) => el("span", { class: "safari-btn", html: icon(name) });
  return el("div", { class: "safari-bottom", "aria-hidden": "true" },
    button("i-chevron-left"),
    button("i-chevron-right"),
    button("i-share"),
    button("i-book"),
    button("i-copy")
  );
}

function androidToolbar() {
  return el("div", { class: "android-toolbar", "aria-hidden": "true" },
    el("span", { class: "android-omnibox" }, securePill("android-pill")),
    el("span", { class: "android-tabcount", text: "1" }),
    el("span", { class: "android-menu", html: icon("i-dots") })
  );
}

function tabletToolbar(os) {
  const button = (name) => el("span", { class: "safari-btn", html: icon(name) });
  const trailing = os === "android"
    ? [el("span", { class: "android-tabcount", text: "1" }), el("span", { class: "android-menu", html: icon("i-dots") })]
    : [button("i-share"), button("i-book"), button("i-copy")];
  return el("div", { class: `tablet-toolbar tablet-toolbar--${os}`, "aria-hidden": "true" },
    button("i-chevron-left"),
    button("i-chevron-right"),
    securePill("tablet-pill"),
    ...trailing
  );
}

function macWindowBar() {
  return el("div", { class: "mac-bar", "aria-hidden": "true" },
    el("span", { class: "traffic" }, el("i"), el("i"), el("i")),
    el("span", { class: "mac-nav", html: `${icon("i-chevron-left")}${icon("i-chevron-right")}` }),
    el("span", { class: "mac-address" },
      el("span", { class: "safari-secure", html: icon("i-lock") }),
      el("span", { class: "safari-url", text: prettyUrl(state.settings.url) })
    ),
    el("span", { class: "mac-actions", html: `${icon("i-share")}${icon("i-plus")}${icon("i-tab")}` })
  );
}

function windowsWindowBar() {
  const control = (name, extra = "") =>
    el("span", { class: `win-ctl${extra}`, html: icon(name) });
  return el("div", { class: "win-chrome", "aria-hidden": "true" },
    el("div", { class: "win-tabstrip" },
      el("span", { class: "win-tab" },
        el("span", { class: "win-favicon", html: icon("i-globe") }),
        el("span", { class: "win-tab-title", text: hostOf(state.settings.url) || "New Tab" }),
        el("span", { class: "win-tab-close", html: icon("i-close") })
      ),
      el("span", { class: "win-tab-add", html: icon("i-plus") }),
      el("span", { class: "win-window-controls" },
        control("i-minus"),
        control("i-square"),
        control("i-close", " win-ctl--close")
      )
    ),
    el("div", { class: "win-toolbar" },
      el("span", { class: "win-nav", html: `${icon("i-chevron-left")}${icon("i-chevron-right")}${icon("i-reload")}` }),
      el("span", { class: "win-omnibox" },
        el("span", { class: "safari-secure", html: icon("i-lock") }),
        el("span", { class: "safari-url", text: prettyUrl(state.settings.url) })
      ),
      el("span", { class: "win-actions", html: `${icon("i-star")}${icon("i-dots")}` })
    )
  );
}

function loadImage(src) {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = reject;
    image.src = src;
  });
}

async function captureFrame(article, device, entry) {
  if (!chrome.tabs || typeof chrome.tabs.captureVisibleTab !== "function") {
    showToast("Screenshots need a Chromium browser. Open the viewport in a window instead.", "error");
    return;
  }
  const frame = article.querySelector(".device-frame");
  if (!frame) return;

  try {
    const tab = await chrome.tabs.getCurrent();
    const dataUrl = await chrome.tabs.captureVisibleTab(tab && tab.windowId, { format: "png" });
    const image = await loadImage(dataUrl);

    const rect = frame.getBoundingClientRect();
    const scaleX = image.naturalWidth / window.innerWidth;
    const scaleY = image.naturalHeight / window.innerHeight;
    const sx = Math.max(0, rect.left * scaleX);
    const sy = Math.max(0, rect.top * scaleY);
    const sw = Math.min(image.naturalWidth - sx, rect.width * scaleX);
    const sh = Math.min(image.naturalHeight - sy, rect.height * scaleY);
    if (sw <= 0 || sh <= 0) {
      showToast("Scroll the viewport into view, then try again.", "error");
      return;
    }

    const canvas = document.createElement("canvas");
    canvas.width = Math.round(sw);
    canvas.height = Math.round(sh);
    const context = canvas.getContext("2d");
    context.drawImage(image, sx, sy, sw, sh, 0, 0, canvas.width, canvas.height);

    const dims = orientedSize(device, entry.orientation);
    const name = `${device.name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "")}-${dims.width}x${dims.height}.png`;
    const blob = await new Promise((resolve) => canvas.toBlob(resolve, "image/png"));
    if (!blob) {
      showToast("Could not encode the screenshot.", "error");
      return;
    }
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = name;
    document.body.append(link);
    link.click();
    link.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 5000);
    showToast(`Saved ${name}`);
  } catch {
    showToast("Could not capture this viewport.", "error");
  }
}

function updateFrame(article, device, entry) {
  const dims = orientedSize(device, entry.orientation);
  const metrics = metricsFor(device);
  const chrome = chromeFor(device);
  const frame = article.querySelector(".device-frame");
  if (!frame) return;

  article.classList.toggle("is-landscape", entry.orientation === "landscape");
  article.dataset.orientation = entry.orientation;
  const size = article.querySelector(".device-size");
  if (size) size.textContent = `${dims.width} × ${dims.height}`;

  frame.style.setProperty("--w", `${dims.width}px`);
  frame.style.setProperty("--h", `${dims.height}px`);
  frame.style.setProperty("--screen-h", `${dims.height - (chrome.top || 0) - (chrome.bottom || 0)}px`);
  article._metrics = {
    outerWidth: dims.width + metrics.pad * 2,
    outerHeight: dims.height + metrics.pad * 2
  };
}

function rotateFrame(deviceId) {
  const entry = state.settings.devices.find((item) => item.id === deviceId);
  const device = resolveDevice(deviceId, state.settings.customDevices);
  const article = findArticle(deviceId);
  if (!entry || !device || !article) return;
  entry.orientation = entry.orientation === "landscape" ? "portrait" : "landscape";
  updateFrame(article, device, entry);
  applyScales();
  scheduleSave();
}

async function popoutFrame(device, entry) {
  if (!state.settings.url) return;
  const dims = orientedSize(device, entry.orientation);
  const response = await sendMessage({
    type: "viewer:popout",
    url: state.settings.url,
    width: dims.width,
    height: dims.height
  });
  if (response && response.ok) {
    if (response.window === false) showToast("Opened in a new tab instead of a popup.");
  } else {
    showToast("Could not open a preview window.", "error");
  }
}

function removeDevice(deviceId) {
  const index = state.settings.devices.findIndex((entry) => entry.id === deviceId);
  if (index === -1) return;
  state.settings.devices.splice(index, 1);
  const article = findArticle(deviceId);
  if (article) article.remove();
  scheduleSave();
  renderSidebar();
  updateChrome();
  updateCounts();
  updateEmptyState();
  applyScales();
  refreshStatus();
}

function toggleDevice(deviceId) {
  const selected = state.settings.devices.some((entry) => entry.id === deviceId);
  if (selected) {
    removeDevice(deviceId);
    return;
  }

  const device = resolveDevice(deviceId, state.settings.customDevices);
  if (!device) return;
  const entry = { id: deviceId, orientation: "portrait" };
  state.settings.devices.push(entry);
  scheduleSave();

  if (state.settings.url) {
    appendFrame(entry, device);
    updateCounts();
    updateEmptyState();
    applyScales();
    armStatusTimeout();
    refreshStatus();
  }

  renderSidebar();
  updateChrome();
}

function deleteCustomDevice(deviceId) {
  const device = state.settings.customDevices.find((item) => item.id === deviceId);
  if (!device) return;
  state.settings.customDevices = state.settings.customDevices.filter((item) => item.id !== deviceId);
  if (state.settings.devices.some((entry) => entry.id === deviceId)) {
    removeDevice(deviceId);
  } else {
    scheduleSave();
    renderSidebar();
  }
  showToast(`${device.name} removed.`);
}

function addCustomDevice() {
  const name = customName.value.trim();
  const width = Math.round(Number(customWidth.value));
  const height = Math.round(Number(customHeight.value));
  if (!name || !Number.isFinite(width) || !Number.isFinite(height)) {
    customForm.reportValidity();
    return;
  }
  if (width < 120 || width > 8000 || height < 120 || height > 8000) {
    showToast("Width and height must be between 120 and 8000 px.", "error");
    return;
  }

  const device = {
    id: `custom-${Date.now().toString(36)}`,
    name: name.slice(0, 60),
    width,
    height,
    dpr: 1,
    kind: "custom",
    cutout: null
  };
  state.settings.customDevices.push(device);
  const entry = { id: device.id, orientation: "portrait" };
  state.settings.devices.push(entry);

  customDialog.close();
  scheduleSave();
  renderSidebar();

  if (state.settings.url) {
    appendFrame(entry, device);
    updateCounts();
    updateEmptyState();
    applyScales();
    refreshStatus();
    armStatusTimeout();
  }

  updateChrome();
  showToast(`${device.name} added.`);
}

function renderSidebar() {
  const filter = state.filter.trim().toLowerCase();
  const groups = DEVICE_GROUPS.map((group) => ({
    id: group.id,
    label: group.label,
    devices: group.devices
  }));

  if (state.settings.customDevices.length) {
    groups.push({ id: "custom", label: "Custom", devices: state.settings.customDevices });
  }

  const fragment = document.createDocumentFragment();
  let total = 0;

  for (const group of groups) {
    const devices = group.devices.filter((device) => {
      if (!filter) return true;
      return device.name.toLowerCase().includes(filter);
    });
    if (!devices.length) continue;

    const section = el("section", { class: "device-group" });
    const label = el("h3", { class: "group-label", text: group.label });
    section.append(label);

    for (const device of devices) {
      total += 1;
      section.append(presetRow(device, group.id === "custom"));
    }
    fragment.append(section);
  }

  if (!total) {
    fragment.append(el("div", { class: "list-empty", text: "No devices match that filter." }));
  }
  deviceList.replaceChildren(fragment);
  updateCounts();
}

function presetRow(device, custom) {
  const selected = state.settings.devices.some((entry) => entry.id === device.id);
  const glyphKind = device.kind === "custom" ? "custom" : shellFor(device);
  const button = el("button", {
    type: "button",
    class: "preset",
    "data-device-id": device.id,
    "aria-pressed": selected ? "true" : "false",
    title: `${device.name} — ${device.width} × ${device.height}`
  },
    el("span", { class: `preset-glyph preset-glyph--${glyphKind}` }),
    el("span", { class: "preset-info" },
      el("span", { class: "preset-name", text: device.name }),
      el("span", { class: "preset-size", text: `${device.width} × ${device.height}` })
    ),
    el("span", { class: "preset-check", html: icon("i-check") })
  );

  const row = el("div", { class: "preset-row" }, button);
  if (custom) {
    row.append(el("button", {
      type: "button",
      class: "preset-delete",
      "data-delete-device": device.id,
      title: `Delete ${device.name}`,
      "aria-label": `Delete ${device.name}`,
      html: icon("i-trash")
    }));
  }
  return row;
}

// Rebuild every viewport in place, keeping its device and orientation. Used
// when a setting changes the shell itself (bare mode).
function rerenderFrames() {
  const entries = state.settings.devices.slice();
  state.blockTimers.forEach((timer) => window.clearTimeout(timer));
  state.blockTimers.clear();
  frames.replaceChildren();
  for (const entry of entries) {
    const device = resolveDevice(entry.id, state.settings.customDevices);
    if (device) appendFrame(entry, device);
  }
  updateCounts();
  updateEmptyState();
  applyScales();
  refreshStatus();
  armStatusTimeout();
}

function updateChrome() {
  selectedCount.textContent = String(state.settings.devices.length);
  syncToggle.setAttribute("aria-checked", state.settings.sync ? "true" : "false");
  bareToggle.setAttribute("aria-checked", state.settings.bare ? "true" : "false");
  updateZoomChrome();
  updateSyncChrome();
  applySidebarChrome();
}

function applySidebarChrome() {
  const collapsed = !!state.settings.sidebarCollapsed;
  workspace.classList.toggle("is-sidebar-collapsed", collapsed);
  sidebarToggle.setAttribute("aria-expanded", collapsed ? "false" : "true");
  sidebarToggle.setAttribute("title", collapsed ? "Show devices panel ([)" : "Hide devices panel ([)");
  sidebarToggle.setAttribute("aria-label", collapsed ? "Show devices panel" : "Hide devices panel");
  revealSidebar.hidden = !collapsed;
}

function updateZoomChrome() {
  if (state.settings.zoomMode === "fit") {
    zoomFit.textContent = "Fit";
    zoomFit.classList.add("is-fit");
    zoomFit.title = `Fit to height (${Math.round(state.lastFitScale * 100)}%) — 0`;
  } else {
    zoomFit.textContent = `${Math.round(state.settings.zoom * 100)}%`;
    zoomFit.classList.remove("is-fit");
    zoomFit.title = "Return to fit (0)";
  }
}

function updateSyncChrome() {
  syncToggle.setAttribute("aria-checked", state.settings.sync ? "true" : "false");
}

function updateCounts() {
  const count = frames.children.length;
  viewportCount.textContent = `${count} viewport${count === 1 ? "" : "s"}`;
  selectedCount.textContent = String(state.settings.devices.length);
}

function updateEmptyState() {
  const hasFrames = frames.children.length > 0;
  empty.hidden = hasFrames;
  if (hasFrames) return;

  if (state.settings.url) {
    emptyTitle.textContent = "Add a viewport";
    emptyCopy.textContent = "Pick a device from the sidebar, or create a custom size to start previewing.";
  } else {
    emptyTitle.textContent = "See your site at every size";
    emptyCopy.textContent = "Enter a URL above, or open Responsive Lens from any tab you are browsing.";
  }
}

function applyScales() {
  if (!state.settings) return;
  const articles = [...frames.querySelectorAll(".device")];
  if (!articles.length) return;

  const available = Math.max(160, canvas.clientHeight - FIT_CHROME);
  const mode = state.settings.zoomMode;
  let fitScale = 1;

  if (mode === "fit") {
    fitScale = Math.min(1, ...articles.map((article) => available / article._metrics.outerHeight));
    fitScale = Math.max(0.05, fitScale);
  }
  state.lastFitScale = fitScale;

  for (const article of articles) {
    const scale = mode === "fit"
      ? Math.min(1, Math.max(0.05, available / article._metrics.outerHeight))
      : state.settings.zoom;
    const frame = article.querySelector(".device-frame");
    const scaler = article.querySelector(".device-scaler");
    if (!frame || !scaler) continue;
    frame.style.setProperty("--scale", String(scale));
    scaler.style.width = `${article._metrics.outerWidth * scale}px`;
    scaler.style.height = `${article._metrics.outerHeight * scale}px`;
    article.style.width = `${Math.max(154, article._metrics.outerWidth * scale)}px`;
  }

  updateZoomChrome();
}

function stepZoom(delta) {
  const base = state.settings.zoomMode === "fit" ? state.lastFitScale : state.settings.zoom;
  state.settings.zoomMode = "manual";
  state.settings.zoom = clamp(Math.round((base + delta) * 100) / 100, MIN_ZOOM, MAX_ZOOM);
  scheduleSave();
  updateZoomChrome();
  applyScales();
}

function postToFrame(iframe, action, payload = {}) {
  try {
    iframe.contentWindow.postMessage({ type: SYNC_NS, action, ...payload }, "*");
  } catch {
    // Detached frames throw; ignore them.
  }
}

function broadcastSyncToFrames(action) {
  for (const iframe of frames.querySelectorAll("iframe")) {
    postToFrame(iframe, action);
  }
}

function onFrameScroll(event) {
  if (!state.settings) return;
  const data = event.data;
  if (!data || data.type !== SYNC_NS) return;

  const source = [...frames.querySelectorAll("iframe")].find((iframe) => iframe.contentWindow === event.source);
  if (!source) return;

  if (data.action === "hello") {
    const article = source.closest(".device");
    if (article) {
      article.classList.add("is-reachable");
      article.classList.remove("is-blocked");
      const timer = state.blockTimers.get(article);
      if (timer) {
        window.clearTimeout(timer);
        state.blockTimers.delete(article);
      }
      const overlay = article.querySelector(".frame-blocked");
      if (overlay) overlay.hidden = true;
    }
    if (state.settings.sync) postToFrame(source, "enable");
    return;
  }

  if (!state.settings.sync || data.action !== "scroll") return;
  if (performance.now() < state.suppressScrollUntil) return;

  const ratio = Number(data.ratio);
  const anchor = data.anchor && typeof data.anchor === "object" ? data.anchor : null;
  if (!Number.isFinite(ratio) && !anchor) return;

  state.suppressScrollUntil = performance.now() + 180;
  for (const iframe of frames.querySelectorAll("iframe")) {
    if (iframe === source) continue;
    postToFrame(iframe, "scroll", anchor ? { ratio, anchor } : { ratio });
  }
}

function refreshStatus() {
  if (!state.settings.url || !frames.children.length) {
    setStatus("Ready");
    clearTimeout(state.statusTimer);
    return;
  }
  const total = frames.children.length;
  const loaded = frames.querySelectorAll(".device.is-loaded").length;
  if (loaded >= total) {
    setStatus("Ready");
    clearTimeout(state.statusTimer);
  } else {
    setStatus(`Loading ${loaded}/${total}…`);
  }
}

function armStatusTimeout() {
  clearTimeout(state.statusTimer);
  state.statusTimer = window.setTimeout(() => {
    const total = frames.children.length;
    const loaded = frames.querySelectorAll(".device.is-loaded").length;
    if (total && loaded < total) {
      setStatus("Some frames are still loading…");
    }
  }, 14000);
}

function onKeyDown(event) {
  if (event.metaKey || event.ctrlKey || event.altKey) return;
  const active = document.activeElement;
  const tag = active && active.tagName;
  const typing = tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT" || (active && active.isContentEditable);
  const openDialog = document.querySelector("dialog[open]");

  if (event.key === "Escape" && openDialog) {
    openDialog.close();
    return;
  }
  if (typing || openDialog) return;

  if (event.key === "/") {
    event.preventDefault();
    urlInput.focus();
    urlInput.select();
  } else if (event.key === "r" || event.key === "R") {
    if (state.settings.url) loadUrl(state.settings.url);
  } else if (event.key === "s" || event.key === "S") {
    syncToggle.click();
  } else if (event.key === "0") {
    zoomFit.click();
  } else if (event.key === "+" || event.key === "=") {
    stepZoom(0.05);
  } else if (event.key === "-" || event.key === "_") {
    stepZoom(-0.05);
  } else if (event.key === "[") {
    sidebarToggle.click();
  } else if (event.key === "b" || event.key === "B") {
    bareToggle.click();
  }
}

init();
