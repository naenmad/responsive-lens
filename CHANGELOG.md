# Changelog

All notable changes to this project are documented here. The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/) and the project uses [Semantic Versioning](https://semver.org/).

## [0.4.0] — 2026-12-11

### Added

- **Per-platform browser chrome.** Chrome now follows the device's operating system instead of drawing Safari everywhere:
  - iPhones: iOS status bar, notch / Dynamic Island, Safari address pill, bottom Safari toolbar.
  - Android phones (Pixel, Galaxy): punch-hole status bar, Chrome omnibox, tab counter, overflow menu and Android gesture bar.
  - iPads: iPadOS status bar, camera dot and a Safari tablet toolbar.
  - Android tablets (Galaxy Tab): status bar and a Chrome tablet toolbar.
  - MacBooks: monitor bezel with camera, plus a macOS Safari window (traffic lights, address field, share/add/tab buttons).
  - Windows laptops and desktops: monitor bezel, plus a Chrome window with tab strip, omnibox and minimize/maximize/close controls.
- `os` metadata on every device preset and a `chromeFor()` helper that maps it to the right chrome and insets.

### Changed

- Browser chrome is now carved out of the device height for laptops and desktops too, so the outer dimensions stay realistic and the page is never covered.
- Laptops, desktops and custom sizes gained a monitor bezel.

## [0.3.0] — 2026-12-11

### Added

- **Realistic iPhone shell.** Phones now draw a faux iOS status bar (time, signal, Wi‑Fi, battery), a translucent Safari-style address pill, a bottom browser toolbar, a refined metallic bezel and side buttons alongside the existing notch / Dynamic Island. The chrome is drawn as an overlay, so the iframe keeps its exact CSS viewport size.
- **Screenshot button.** Every viewport has a camera button that captures the viewer tab, crops the device frame, and downloads a PNG named after the device and its size.

### Changed

- Added the `<all_urls>` host permission, which `captureVisibleTab` requires for screenshots.

### Notes

- Screenshots use `chrome.tabs.captureVisibleTab`, which WebKit browsers do not expose. In Search, Orion and Safari the button shows a notice instead; the page can still be opened in a window.

## [0.2.2] — 2026-12-11

### Added

- **Collapsible devices sidebar.** A toolbar toggle (or `[`) hides the device list so the viewports use the full window. The state is remembered between sessions.

## [0.2.1] — 2026-12-11

### Added

- **Right-click entry.** Choose **Open in Responsive Lens** from the page or link context menu to preview the current page or a link's target, reusing an existing viewer tab when one is open.

## [0.2.0] — 2026-12-11

### Added

- **Blocked-frame detection.** When a site refuses to be framed (for example in WebKit browsers that enforce `X-Frame-Options` and expose no extension API to relax it), the viewer replaces the blank iframe with an **Open in window** card, so the limitation is visible and one click away from a working preview.
- A notice that explains the WebKit response-header limitation and points to the open-in-window action.

### Changed

- Documented the WebKit/Search `X-Frame-Options` limitation in the README and clarified that the header-relaxation rule is Chromium-only.

## [0.1.0] — 2026-12-11

### Added

- Initial open-source release.
- Multi-viewport previews with 22 device presets and custom sizes.
- Device shells with notches, dynamic islands, cameras and browser chrome.
- Fit, zoom and per-viewport rotation.
- Proportional scroll sync through a content script.
- Current-tab URL loading, reload all, pop-out preview windows.
- Temporary, per-tab `declarativeNetRequest` rules to relax frame headers.
- Local settings persistence and sanitizing.
- Keyboard shortcuts.
- Demo site, unit tests, Playwright end-to-end test, manifest validation and CI.
