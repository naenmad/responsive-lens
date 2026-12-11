const LOCAL_NAME = /^(localhost|127(?:\.\d{1,3}){3}|0\.0\.0\.0|\[::1\]|::1)(?::\d+)?(?:[/?#]|$)/i;
const HOST_PORT = /^[\w.-]+:\d+(?:[/?#]|$)/;

export function normalizeUrl(input) {
  if (typeof input !== "string") return null;

  let value = input.trim();
  if (!value) return null;

  if (value.startsWith("//")) {
    value = "https:" + value;
  } else if (LOCAL_NAME.test(value) || HOST_PORT.test(value)) {
    value = "http://" + value;
  } else if (!/^[a-z][a-z0-9+.-]*:/i.test(value)) {
    value = "https://" + value;
  }

  try {
    const url = new URL(value);
    if (url.protocol !== "http:" && url.protocol !== "https:") return null;
    if (!url.hostname) return null;
    return url.href;
  } catch {
    return null;
  }
}

export function hostOf(url) {
  try {
    return new URL(url).hostname;
  } catch {
    return "";
  }
}

export function isLocalHost(host) {
  return /^(localhost|127(?:\.\d{1,3}){3}|0\.0\.0\.0|\[::1\]|::1)$/i.test(host || "");
}

export function prettyUrl(url) {
  try {
    const parsed = new URL(url);
    return parsed.host + (parsed.pathname === "/" ? "" : parsed.pathname) + parsed.search;
  } catch {
    return url || "";
  }
}
