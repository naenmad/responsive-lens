import { ALL_DEVICES, DEFAULT_DEVICE_IDS } from "./devices.js";

const STORAGE_KEY = "responsive-lens.settings.v1";
const hasChromeStorage = typeof chrome !== "undefined" && chrome.storage && chrome.storage.local;

export const DEFAULT_SETTINGS = Object.freeze({
  url: "",
  devices: DEFAULT_DEVICE_IDS.map((id) => ({ id, orientation: "portrait" })),
  sync: true,
  zoomMode: "fit",
  zoom: 1,
  sidebarCollapsed: false,
  // "bare" hides the device shells (status bar, browser chrome, bezel) so the
  // viewport shows only the page, at the device's exact CSS size.
  bare: false,
  customDevices: []
});

function cloneDefaults() {
  return JSON.parse(JSON.stringify(DEFAULT_SETTINGS));
}

function cleanDevice(entry) {
  if (!entry || typeof entry.id !== "string") return null;
  return {
    id: entry.id,
    orientation: entry.orientation === "landscape" ? "landscape" : "portrait"
  };
}

function cleanCustomDevice(device) {
  if (!device || typeof device.id !== "string" || typeof device.name !== "string") return null;
  const width = Math.round(Number(device.width));
  const height = Math.round(Number(device.height));
  if (!Number.isFinite(width) || !Number.isFinite(height)) return null;
  if (width < 120 || width > 8000 || height < 120 || height > 8000) return null;
  return {
    id: device.id,
    name: device.name.slice(0, 60),
    width,
    height,
    dpr: 1,
    kind: "custom",
    cutout: null
  };
}

export function sanitizeSettings(raw) {
  const defaults = cloneDefaults();
  if (!raw || typeof raw !== "object") return defaults;

  const knownIds = new Set(ALL_DEVICES.map((device) => device.id));
  const customDevices = Array.isArray(raw.customDevices)
    ? raw.customDevices.map(cleanCustomDevice).filter(Boolean).slice(0, 40)
    : [];
  const customIds = new Set(customDevices.map((device) => device.id));

  const devices = Array.isArray(raw.devices)
    ? raw.devices.map(cleanDevice).filter((entry) => entry && (knownIds.has(entry.id) || customIds.has(entry.id)))
    : defaults.devices;

  const zoom = Number(raw.zoom);
  const settings = {
    url: typeof raw.url === "string" && /^https?:\/\//i.test(raw.url) ? raw.url : "",
    devices,
    sync: typeof raw.sync === "boolean" ? raw.sync : defaults.sync,
    zoomMode: raw.zoomMode === "manual" ? "manual" : "fit",
    zoom: Number.isFinite(zoom) ? Math.min(1.5, Math.max(0.2, zoom)) : defaults.zoom,
    sidebarCollapsed: typeof raw.sidebarCollapsed === "boolean" ? raw.sidebarCollapsed : defaults.sidebarCollapsed,
    bare: typeof raw.bare === "boolean" ? raw.bare : defaults.bare,
    customDevices
  };

  return settings;
}

export async function loadSettings() {
  try {
    if (hasChromeStorage) {
      const result = await chrome.storage.local.get(STORAGE_KEY);
      return sanitizeSettings(result && result[STORAGE_KEY]);
    }
    const stored = localStorage.getItem(STORAGE_KEY);
    return sanitizeSettings(stored ? JSON.parse(stored) : null);
  } catch {
    return cloneDefaults();
  }
}

export async function saveSettings(settings) {
  const clean = sanitizeSettings(settings);
  try {
    if (hasChromeStorage) {
      await chrome.storage.local.set({ [STORAGE_KEY]: clean });
    } else {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(clean));
    }
  } catch {
    // Storage can be unavailable in private windows. The viewer keeps working in memory.
  }
}
