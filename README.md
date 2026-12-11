<p align="center">
  <img src="extension/assets/logo.svg" width="76" height="76" alt="Responsive Lens icon">
</p>

<h1 align="center">Responsive Lens</h1>

<p align="center">
  <strong>See your site at every size.</strong><br>
  An open-source, multi-viewport responsive design tester for Chrome and WebKit browsers with Chrome extension support.
</p>

<p align="center">
  <a href="LICENSE"><img src="https://img.shields.io/badge/license-MIT-c8f65a?style=flat-square" alt="MIT license"></a>
  <img src="https://img.shields.io/badge/manifest-v3-c8f65a?style=flat-square" alt="Manifest V3">
  <img src="https://img.shields.io/badge/tracking-none-c8f65a?style=flat-square" alt="No tracking">
  <a href="../../issues"><img src="https://img.shields.io/badge/PRs-welcome-c8f65a?style=flat-square" alt="PRs welcome"></a>
</p>

![Responsive Lens showing a demo site on an iPhone, an iPad and a MacBook](docs/screenshot.png)

## Why

Responsive Viewer is a paid extension, and many excellent alternatives depend on Chromium-only APIs such as `chrome.debugger` or the side panel. That makes them break in WebKit-based browsers that support Chrome extensions.

Responsive Lens is a small, hackable alternative built only on standard Manifest V3 APIs: frames, storage, tabs, a content script, and temporary network rules. It runs in Chrome and is designed to work in browsers such as **Search** and **Orion** that run WebKit with Chrome extension compatibility.

No account. No build step. No analytics. MIT licensed.

## Features

- **Real multi-viewport previews** — each device is a real iframe at its CSS width, not a fake resize. Heights are the usable screen area below the browser chrome, as they are on a real device.
- **22 device presets** across phones, tablets, laptops and desktops, plus unlimited custom sizes.
- **Per-platform device shells** — iPhones draw an iOS status bar, Dynamic Island or notch, a Safari address pill and a bottom toolbar. Android phones draw a punch-hole status bar, a Chrome omnibox, a tab counter and the Android gesture bar. iPads and Android tablets get their own status bar and browser toolbar, and laptops/desktops get a monitor bezel plus a real macOS Safari or Windows Chrome window (tabs, omnibox and window controls).
- **Screenshot button** — capture a viewport and download a PNG named after the device and its size (Chromium-based browsers; see limitations).
- **Collapsible sidebar** — hide the device list with the button in the sidebar header, or the floating button that replaces it (or press `[`), to give the viewports the whole window.
- **Bare mode** — hide every device shell — status bar, browser chrome, bezel and side buttons — so each viewport is just the page at the device's exact CSS size (or press `B`).
- **Rotate, zoom, fit** — fit everything to the window or inspect at 100% and scroll.
- **Proportional sync scrolling** — scroll one viewport, and the others follow.
- **Pop out** any viewport into a window sized for that device when a site refuses to be framed.
- **Open the current tab** in one click, or **right-click → Open in Responsive Lens** on any page or link. Reload all frames with `R`.
- **Remembers your setup** locally: URL, selected devices, orientation, zoom and sync preference.
- **Keyboard friendly** and dependency-free at runtime.

## Install

### Chrome, Edge, Brave, Arc, Vivaldi

1. [Download the latest release](https://github.com/naenmad/responsive-lens/releases/latest) and unzip it, or clone this repository.
2. Open `chrome://extensions` (or `edge://extensions`, etc.).
3. Turn on **Developer mode**.
4. Click **Load unpacked** and select the `extension/` folder.
5. Pin Responsive Lens to the toolbar.

There is no build step. The `extension/` folder is the extension.

### Search, Orion and other WebKit browsers

Open the browser's extension manager, enable developer mode, and choose **Load unpacked** / **Install extension from folder**, then select the `extension/` folder.

Responsive Lens avoids `chrome.debugger`, side panels and other Chromium-only surfaces on purpose. It uses `tabs`, `storage`, `contextMenus`, `declarativeNetRequest` and content scripts, which are supported by the Chrome extension compatibility layer in WebKit browsers.

> Safari itself is not supported directly: Safari uses a different extension package format. The core code is plain web technology, so a Safari port is possible.

### Releases

If you downloaded a release ZIP, unzip it and load the unzipped folder as an unpacked extension. Keep the folder somewhere permanent — browsers load unpacked extensions from disk.

## Usage

1. Open a site you want to test.
2. Click the Responsive Lens toolbar icon. The viewer opens with that URL already loaded.
3. Pick devices from the sidebar. Click a selected device again to remove it.
4. Use **Sync scroll** to compare sections across viewports.
5. Use **Fit** to fit viewports to the window, or `+` / `−` to zoom.
6. Click the **camera** button on a device to download a screenshot of that viewport.
7. If a site stays blank in a frame, click the **pop-out** button on that device. It opens the URL in a window sized to the device.

You can also **right-click anywhere on a page** (or on a link) and choose **Open in Responsive Lens**. It opens the current page — or the link's target — in the viewer, reusing an existing viewer tab when one is open.

### Keyboard shortcuts

| Key | Action |
| --- | --- |
| `/` | Focus the URL bar |
| `R` | Reload all frames |
| `S` | Toggle sync scroll |
| `[` | Show or hide the devices sidebar |
| `B` | Toggle bare mode (hide device chrome) |
| `+` / `−` | Zoom in / out |
| `0` | Fit to height |
| `Esc` | Close a dialog |

## How it works

Each viewport is an `<iframe>` whose CSS width matches the selected device. Device shells carve the platform's status bar and browser chrome out of the device height, so the iframe gets the usable screen area (the size label still shows the device's nominal resolution). The browser chrome follows the device's operating system: Safari on iPhones and iPads, Chrome on Pixel and Galaxy devices, and a macOS Safari or Windows Chrome window on laptops and desktops. The viewer scales the frame visually with a CSS transform so tall devices fit on screen. A content script in each frame handles proportional scroll sync.

Some sites send `X-Frame-Options: DENY` or a `Content-Security-Policy: frame-ancestors` directive. In Chromium, the extension adds a **session-only** `declarativeNetRequest` rule that removes those framing headers for **subframe responses inside the preview tab only**. The rule is removed when the tab closes or navigates away.

That rule is why the extension asks for access to all sites. It is never used to read, collect or transmit page data. If the rule cannot be applied, the viewer still works for sites that allow framing, and the pop-out button is available as a fallback.

WebKit browsers (Search, Orion, Safari) do not let extensions rewrite response headers, so the Chromium rule has no effect there. When a frame is blocked, the content script never runs, and the viewer swaps the blank frame for an **Open in window** card. A window is a top-level navigation, so the page always renders — just resize it to test breakpoints.

If a Chromium-based browser's extension layer cannot scope header rules to a single tab, the viewer falls back to a host-only rule for the site being previewed. The viewer shows a notice when that happens, and the rule is still removed when the preview tab closes or navigates away.

### Permissions

| Permission | Why |
| --- | --- |
| `tabs` | Read the current tab's URL and open a device-sized popup window. |
| `storage` | Remember devices, URL and preferences locally. |
| `contextMenus` | Add the **Open in Responsive Lens** right-click entry. |
| `declarativeNetRequest` | Apply the temporary framing-header rule described above. |
| Host access (`<all_urls>`, `http://*/*`, `https://*/*`) | Inject the scroll-sync content script, match the temporary framing rule, and let `captureVisibleTab` take screenshots. Only the preview tab is captured, and only when you press the camera button. |

## Privacy

Responsive Lens has no server, no analytics, no accounts and no remote configuration. The only network requests are the pages you choose to preview. Settings stay in `chrome.storage.local`.

## Limitations

- **WebKit and X-Frame-Options** — this is the big one. WebKit browsers (Search, Orion, and Safari) enforce `X-Frame-Options` and `frame-ancestors` inside iframes and expose no extension API to override them. Chromium relaxes those headers through `declarativeNetRequest`, but WebKit drops response-header rules, so the same code cannot unblock a page there. The viewer detects this and shows an **Open in window** card on each viewport; a window is a top-level navigation, so it always loads. The paid Responsive Viewer has the same limitation — it uses the same technique.
- **Frame busting** — a few sites use JavaScript to break out of frames. Use the pop-out button.
- **Inner scroll containers** — sync scroll follows the page window. Sites that scroll an inner `<div>` may not sync.
- **Authentication** — some sites block their content inside cross-origin frames even when framing headers are relaxed.
- **Rendering fidelity** — presets reproduce CSS viewport sizes, not device pixel ratio, touch events, user-agent strings or WebKit-specific quirks. It is a layout tool, not a device lab.
- **Screenshots need a Chromium-based browser.** The camera button uses `chrome.tabs.captureVisibleTab`, which WebKit's extension layer does not expose. In Search, Orion and Safari it shows a notice instead.
- Many heavy frames at once will use memory. Remove devices you are not using.

## Development

Requirements: Node.js 20+ for tests and Playwright for the optional end-to-end test.

```bash
npm install
npm test          # unit tests + manifest validation
npm run test:e2e  # optional: loads the extension in Chromium (needs a display)
npx playwright install chromium
```

The end-to-end test starts its own demo server, so it does not need a separate process. To regenerate the README screenshot:

```bash
npm run test:e2e:screenshot
```

To try the demo page manually:

```bash
python3 -m http.server 4173 -d demo
```

Then load `http://localhost:4173` in the viewer.

### Project structure

```text
extension/
  manifest.json        Manifest V3 definition
  background.js        Viewer tabs, current-tab URL, popups, temporary header rules
  content/sync.js      Proportional scroll sync inside preview frames
  viewer.html          Viewer shell
  styles.css           Viewer UI
  src/
    viewer.js          Viewer logic and rendering
    devices.js         Device presets and frame metrics
    storage.js         Settings persistence and sanitizing
    url.js             URL normalization
demo/                  Responsive demo page used by tests and screenshots
tests/                 Unit and Playwright end-to-end tests
scripts/               Validation, icons, e2e helpers
```

### Adding a device preset

Add an entry to the right group in `extension/src/devices.js`:

```js
{ id: "pixel-9", name: "Pixel 9", width: 412, height: 923, dpr: 2.625, kind: "phone", cutout: "punch" }
```

Keep IDs unique. `kind` picks the shell: `phone`, `tablet`, `laptop` or `desktop`. `cutout` is optional: `island`, `notch`, `punch` or `camera`. Then run `npm test`.

### Design notes

- No runtime dependencies, no bundler, no remote fonts.
- The viewer uses ES modules and a small DOM helper; there is no framework.
- Settings are sanitized on read, so a broken or old value cannot break the UI.
- The extension pages intentionally avoid inline scripts to stay compatible with extension CSPs.

## Contributing

Issues and pull requests are welcome. Please read [CONTRIBUTING.md](CONTRIBUTING.md) first.

Good first contributions: new device presets, keyboard shortcuts, a Safari port, screenshot export, or testing in another WebKit browser.

## Bahasa Indonesia

Responsive Lens adalah pengganti open source untuk extension responsive viewer berbayar. Extension ini jalan di Chrome dan browser berbasis WebKit yang mendukung ekstensi Chrome (misalnya Search dan Orion), tanpa `chrome.debugger` atau side panel.

Cara pasang: buka halaman extension di browser, aktifkan developer mode, pilih **Load unpacked**, lalu pilih folder `extension/`. Klik ikon di toolbar saat sedang membuka situs yang mau dites. Pilih ukuran HP/tablet/laptop di sidebar, lalu nyalakan **Sync scroll** untuk membandingkan posisi halaman di semua viewport.

Kalau ada situs yang menolak di-embed, pakai tombol pop-out di viewport tersebut. Tidak ada data yang dikirim ke mana pun; semua pengaturan disimpan lokal.

## License

[MIT](LICENSE) © 2026 Ahmad Zulkarnaen

Responsive Lens is an independent project and is not affiliated with Responsive Viewer or its authors.
