# Contributing to Responsive Lens

Thanks for wanting to make Responsive Lens better. This project is intentionally small, dependency-free at runtime, and easy to load as an unpacked extension.

## Development setup

```bash
git clone https://github.com/naenmad/responsive-lens.git
cd responsive-lens
npm install
npm test
```

There is no build step. Load the `extension/` folder as an unpacked extension and reload the extension from the browser's extension page after changing files.

Optional end-to-end test (requires a display and Playwright Chromium):

```bash
npx playwright install chromium
npm run test:e2e
```

## What to work on

- New device presets in `extension/src/devices.js`.
- Compatibility fixes for WebKit-based browsers with Chrome extension support.
- Scroll sync improvements, including inner scroll containers.
- Screenshot export, accessibility fixes, or UI polish.
- Documentation and translations.

Open an issue before starting a large change so we can agree on the approach.

## Guidelines

- Keep runtime dependencies at zero. Dev dependencies are fine for tests and tooling.
- Match the existing style: ES modules, small functions, no framework, no build step.
- Do not add inline scripts to extension pages. Extension CSPs are stricter than normal pages.
- Keep permissions minimal. Any new permission needs a clear justification in the PR.
- Do not add analytics, remote configuration, or tracking.
- Test in Chromium at minimum. If you can, test in Search, Orion, or another WebKit browser with Chrome extension support.
- Add or update tests for logic changes.

## Pull requests

1. Fork the repository and create a branch.
2. Make focused commits with clear messages.
3. Run `npm test`.
4. Describe what changed, how you tested it, and which browsers you tested in.
5. Include a screenshot for UI changes.

## Reporting bugs

Use the issue template and include:

- Browser and version.
- Extension version.
- Steps to reproduce.
- Expected and actual behavior.
- Console errors, if any.
- A public URL that reproduces the issue when possible. Do not include private URLs, tokens, or customer data.

## Code of conduct

Be kind, assume good intent, and keep discussion focused on the work. Harassment or personal attacks are not welcome.
