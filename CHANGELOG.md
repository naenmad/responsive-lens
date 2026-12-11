# Changelog

All notable changes to this project are documented here. The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/) and the project uses [Semantic Versioning](https://semver.org/).

## [0.5.0] — 2026-12-11

### Added

- **Bare mode.** Hide every device shell — status bar, Safari / Chrome chrome, monitor bezel, side buttons and the padding around the screen — so each viewport shows only the page, at the device's exact CSS width and height. Toggle it with the **Bare** switch in the stage bar or press `B`. The choice is remembered.
- A floating **show panel** button appears in the corner when the devices sidebar is hidden.

### Changed

- The sidebar hide button moved from the top bar into the sidebar header, next to the **Devices** title, so the control sits where the panel is.
- **Sync scroll now follows content, not scroll percentage.** Previously every viewport was scrolled to the same *fraction* of its own page height (`scrollY / maxScroll`), which drifts badly once a layout reflows: a 3-column card grid is ~3× taller at phone width, so 50% down the desktop page landed elsewhere on mobile. The content script now reports a structural anchor — a tag path (`SECTION[3] > DIV[1] > DIV[2] > LI[0]`) plus a fractional position inside that element — and every follower resolves the same path and scrolls to the matching spot. Scrolling to the gallery on desktop now shows the gallery on the phone too. A scroll ratio is still sent as a fallback for when the anchored element cannot be found (lazy content, different document).
- The About dialog was redesigned with a hero, feature cards, an accent note, a shortcut grid and a footer; the header now has proper padding and the static version fallback matches the release.

### Fixed

- The About dialog header was missing its horizontal padding, so the title and the close button sat flush against the dialog edges.
- The static version fallback said `0.1.0`; it now matches the current release.
- Sync scroll no longer blanked out when a frame's anchor element was missing; it falls back to the scroll ratio.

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
