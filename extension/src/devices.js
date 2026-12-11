export const DEVICE_GROUPS = [
  {
    id: "phones",
    label: "Phones",
    devices: [
      { id: "iphone-15-pro", name: "iPhone 15 Pro", width: 393, height: 852, dpr: 3, kind: "phone", cutout: "island" },
      { id: "iphone-15-pro-max", name: "iPhone 15 Pro Max", width: 430, height: 932, dpr: 3, kind: "phone", cutout: "island" },
      { id: "iphone-14", name: "iPhone 14", width: 390, height: 844, dpr: 3, kind: "phone", cutout: "notch" },
      { id: "iphone-se", name: "iPhone SE", width: 375, height: 667, dpr: 2, kind: "phone", cutout: null },
      { id: "pixel-8", name: "Pixel 8", width: 412, height: 915, dpr: 2.625, kind: "phone", cutout: "punch" },
      { id: "pixel-8-pro", name: "Pixel 8 Pro", width: 448, height: 998, dpr: 2.625, kind: "phone", cutout: "punch" },
      { id: "galaxy-s24", name: "Galaxy S24", width: 360, height: 780, dpr: 3, kind: "phone", cutout: "punch" },
      { id: "galaxy-s23-ultra", name: "Galaxy S23 Ultra", width: 384, height: 854, dpr: 3, kind: "phone", cutout: "punch" }
    ]
  },
  {
    id: "tablets",
    label: "Tablets",
    devices: [
      { id: "ipad-mini", name: "iPad mini", width: 744, height: 1133, dpr: 2, kind: "tablet", cutout: "camera" },
      { id: "ipad-air", name: "iPad Air", width: 820, height: 1180, dpr: 2, kind: "tablet", cutout: "camera" },
      { id: "ipad-pro-11", name: "iPad Pro 11″", width: 834, height: 1194, dpr: 2, kind: "tablet", cutout: "camera" },
      { id: "ipad-pro-13", name: "iPad Pro 13″", width: 1024, height: 1366, dpr: 2, kind: "tablet", cutout: "camera" },
      { id: "galaxy-tab-s9", name: "Galaxy Tab S9", width: 800, height: 1280, dpr: 2, kind: "tablet", cutout: "camera" }
    ]
  },
  {
    id: "laptops",
    label: "Laptops",
    devices: [
      { id: "macbook-air-13", name: "MacBook Air 13″", width: 1280, height: 832, dpr: 2, kind: "laptop" },
      { id: "macbook-pro-14", name: "MacBook Pro 14″", width: 1512, height: 982, dpr: 2, kind: "laptop" },
      { id: "macbook-pro-16", name: "MacBook Pro 16″", width: 1728, height: 1117, dpr: 2, kind: "laptop" },
      { id: "surface-laptop", name: "Surface Laptop", width: 1368, height: 912, dpr: 1.5, kind: "laptop" }
    ]
  },
  {
    id: "desktops",
    label: "Desktops",
    devices: [
      { id: "desktop-1440", name: "Desktop 1440×900", width: 1440, height: 900, dpr: 1, kind: "desktop" },
      { id: "hd", name: "HD 1366×768", width: 1366, height: 768, dpr: 1, kind: "desktop" },
      { id: "full-hd", name: "Full HD 1920×1080", width: 1920, height: 1080, dpr: 1, kind: "desktop" },
      { id: "qhd", name: "QHD 2560×1440", width: 2560, height: 1440, dpr: 1, kind: "desktop" },
      { id: "uhd", name: "4K 3840×2160", width: 3840, height: 2160, dpr: 1, kind: "desktop" }
    ]
  }
];

export const ALL_DEVICES = DEVICE_GROUPS.flatMap((group) => group.devices);

export const DEFAULT_DEVICE_IDS = ["iphone-15-pro", "ipad-air", "macbook-air-13"];

export const SHELL_METRICS = {
  // Phone chrome (status bar, address bar, toolbar) is carved out of the
  // screen height so the device keeps its real outer proportions.
  phone: { pad: 12, chrome: 0, top: 88, bottom: 60 },
  tablet: { pad: 16, chrome: 0, top: 0, bottom: 0 },
  laptop: { pad: 0, chrome: 34, top: 0, bottom: 0 },
  desktop: { pad: 0, chrome: 34, top: 0, bottom: 0 },
  custom: { pad: 0, chrome: 34, top: 0, bottom: 0 }
};

export function resolveDevice(id, customDevices = []) {
  return ALL_DEVICES.find((device) => device.id === id)
    || customDevices.find((device) => device.id === id)
    || null;
}

export function orientedSize(device, orientation = "portrait") {
  if (orientation === "landscape") {
    return { width: device.height, height: device.width, orientation };
  }
  return { width: device.width, height: device.height, orientation: "portrait" };
}

export function shellFor(device) {
  if (SHELL_METRICS[device.kind]) return device.kind;
  return "custom";
}

export function metricsFor(device) {
  const shell = shellFor(device);
  return { shell, ...SHELL_METRICS[shell] };
}
