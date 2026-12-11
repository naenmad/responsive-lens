const VIEWER_PAGE = "viewer.html";
const RULE_BASE = 900000;
const HEADERS_TO_DROP = [
  "x-frame-options",
  "content-security-policy",
  "content-security-policy-report-only"
];

function isHttpUrl(value) {
  return /^https?:\/\//i.test(value || "");
}

function isViewerUrl(value) {
  return (value || "").startsWith(chrome.runtime.getURL(VIEWER_PAGE));
}

function ruleIdForTab(tabId) {
  return RULE_BASE + tabId;
}

function headerRule(tabId, host) {
  const condition = { resourceTypes: ["sub_frame"] };
  if (tabId >= 0) condition.tabIds = [tabId];
  if (host && !/^(localhost|127(?:\.\d{1,3}){3}|0\.0\.0\.0|\[::1\]|::1)$/i.test(host)) {
    condition.requestDomains = [host];
  }
  return {
    id: ruleIdForTab(tabId),
    priority: 1,
    action: {
      type: "modifyHeaders",
      responseHeaders: HEADERS_TO_DROP.map((header) => ({ header, operation: "remove" }))
    },
    condition
  };
}

async function savedRule(ruleId) {
  try {
    const rules = await chrome.declarativeNetRequest.getSessionRules();
    return rules.find((rule) => rule.id === ruleId) || null;
  } catch {
    return null;
  }
}

function isLocalHost(host) {
  return /^(localhost|127(?:\.\d{1,3}){3}|0\.0\.0\.0|\[::1\]|::1)$/i.test(host || "");
}

async function relaxFrameHeaders(tabId, pageUrl) {
  let host = "";
  try {
    host = new URL(pageUrl).hostname;
  } catch {
    return { ok: false };
  }

  const removeRuleIds = [ruleIdForTab(tabId)];
  const variants = [
    // The whole preview tab is ours, so scoping to the tab also covers redirects.
    { rule: headerRule(tabId, ""), scope: "tab" }
  ];
  if (host && !isLocalHost(host)) {
    variants.push({ rule: headerRule(tabId, host), scope: "tab" });
    variants.push({ rule: headerRule(-1, host), scope: "host" });
  }

  for (const variant of variants) {
    const rule = { ...variant.rule, id: ruleIdForTab(tabId) };
    try {
      await chrome.declarativeNetRequest.updateSessionRules({ removeRuleIds, addRules: [rule] });
      const stored = await savedRule(rule.id);
      if (!stored) {
        // Older engines may not expose saved rules. Trust the variant we asked for.
        return { ok: true, scope: variant.scope };
      }
      const condition = stored.condition || {};
      if (Array.isArray(condition.tabIds) && condition.tabIds.includes(tabId)) {
        return { ok: true, scope: "tab" };
      }
      if (Array.isArray(condition.requestDomains) && condition.requestDomains.includes(host)) {
        return { ok: true, scope: "host" };
      }
      // The engine silently dropped every way to scope the rule. Don't run a broad rule.
      await chrome.declarativeNetRequest.updateSessionRules({ removeRuleIds });
      return { ok: false };
    } catch {
      // WebKit and older Chromium builds reject some condition shapes.
    }
  }

  try {
    await chrome.declarativeNetRequest.updateSessionRules({ removeRuleIds });
  } catch {
    // Nothing else to do.
  }
  return { ok: false };
}

async function releaseFrameHeaders(tabId) {
  if (!Number.isFinite(tabId) || tabId < 0) return;
  try {
    await chrome.declarativeNetRequest.updateSessionRules({
      removeRuleIds: [ruleIdForTab(tabId)]
    });
  } catch {
    // The rule may already be gone.
  }
}

async function clearPreviewRules() {
  try {
    const rules = await chrome.declarativeNetRequest.getSessionRules();
    const ids = rules.map((rule) => rule.id).filter((id) => id >= RULE_BASE);
    if (ids.length) {
      await chrome.declarativeNetRequest.updateSessionRules({ removeRuleIds: ids });
    }
  } catch {
    // Older engines may not expose session rules. Nothing to clean.
  }
}

async function viewerTabs() {
  try {
    const tabs = await chrome.tabs.query({});
    return tabs.filter((tab) => isViewerUrl(tab.url));
  } catch {
    return [];
  }
}

async function focusTab(tab) {
  try {
    await chrome.tabs.update(tab.id, { active: true });
    if (tab.windowId !== undefined && chrome.windows) {
      await chrome.windows.update(tab.windowId, { focused: true });
    }
  } catch {
    // Focusing is best effort.
  }
}

async function openViewerForUrl(sourceUrl) {
  const openViewers = await viewerTabs();

  if (openViewers.length) {
    const target = openViewers[0];
    await focusTab(target);
    if (sourceUrl) {
      try {
        const sending = chrome.tabs.sendMessage(target.id, { type: "viewer:load", url: sourceUrl });
        if (sending && typeof sending.catch === "function") sending.catch(() => {});
      } catch {
        // The viewer may still be starting up.
      }
    }
    return;
  }

  const query = sourceUrl ? `?url=${encodeURIComponent(sourceUrl)}` : "";
  await chrome.tabs.create({ url: chrome.runtime.getURL(VIEWER_PAGE) + query });
}

chrome.action.onClicked.addListener(async (tab) => {
  const sourceUrl = tab && isHttpUrl(tab.url) ? tab.url : "";
  await openViewerForUrl(sourceUrl);
});

const CONTEXT_MENU_ID = "responsive-lens-open";

function createContextMenu() {
  if (!chrome.contextMenus) return;
  chrome.contextMenus.removeAll(() => {
    try {
      chrome.contextMenus.create({
        id: CONTEXT_MENU_ID,
        title: "Open in Responsive Lens",
        contexts: ["page", "frame", "link"]
      });
    } catch {
      // The item may already exist if removeAll failed.
    }
  });
}

if (chrome.contextMenus) {
  chrome.contextMenus.onClicked.addListener(async (info, tab) => {
    if (info.menuItemId !== CONTEXT_MENU_ID) return;
    const sourceUrl = info.linkUrl || info.frameUrl || (tab && tab.url) || "";
    await openViewerForUrl(isHttpUrl(sourceUrl) ? sourceUrl : "");
  });
}

chrome.tabs.onRemoved.addListener((tabId) => {
  releaseFrameHeaders(tabId);
});

chrome.tabs.onUpdated.addListener((tabId, changeInfo) => {
  if (changeInfo.url && !isViewerUrl(changeInfo.url)) {
    releaseFrameHeaders(tabId);
  }
});

chrome.runtime.onInstalled.addListener(() => {
  clearPreviewRules();
  createContextMenu();
});

chrome.runtime.onStartup.addListener(() => {
  clearPreviewRules();
  createContextMenu();
});

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  handleMessage(message, sender)
    .then((result) => sendResponse(result))
    .catch((error) => sendResponse({ ok: false, error: String(error && error.message || error) }));
  return true;
});

async function handleMessage(message, sender) {
  if (!message || typeof message.type !== "string") return { ok: false };

  if (message.type === "viewer:prepare") {
    const tabId = sender.tab && sender.tab.id;
    if (!Number.isFinite(tabId) || !isHttpUrl(message.url)) return { ok: false };
    return relaxFrameHeaders(tabId, message.url);
  }

  if (message.type === "viewer:currentTabUrl") {
    const senderTab = sender.tab || {};
    const windowId = senderTab.windowId;
    const query = Number.isFinite(windowId) ? { windowId } : { currentWindow: true };
    let tabs = [];
    try {
      tabs = await chrome.tabs.query(query);
    } catch {
      tabs = [];
    }
    const candidates = tabs.filter((tab) => {
      if (tab.id === senderTab.id) return false;
      if (!isHttpUrl(tab.url)) return false;
      return !isViewerUrl(tab.url);
    });
    candidates.sort((a, b) => (b.lastAccessed || 0) - (a.lastAccessed || 0));
    return { ok: true, url: candidates[0] ? candidates[0].url : "" };
  }

  if (message.type === "viewer:popout") {
    if (!isHttpUrl(message.url)) return { ok: false };
    const width = Math.round(Math.min(8000, Math.max(260, Number(message.width) || 390))) + 28;
    const height = Math.round(Math.min(8000, Math.max(320, Number(message.height) || 844))) + 96;
    try {
      await chrome.windows.create({
        url: message.url,
        type: "popup",
        width,
        height,
        focused: true
      });
      return { ok: true, window: true };
    } catch {
      try {
        await chrome.tabs.create({ url: message.url, active: true });
        return { ok: true, window: false };
      } catch (error) {
        return { ok: false, error: String(error && error.message || error) };
      }
    }
  }

  return { ok: false };
}
