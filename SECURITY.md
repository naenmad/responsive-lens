# Security policy

## Reporting a vulnerability

Please do not open a public issue for security problems. Use GitHub's private vulnerability reporting on the repository's **Security** tab, or contact the maintainer through GitHub.

Include:

- A description of the issue and its impact.
- Steps to reproduce.
- Affected browser and extension version.
- Any suggested fix.

You can expect an initial response within a few days. Please give the maintainer reasonable time to release a fix before public disclosure.

## Scope

Responsive Lens has no backend and does not collect data. Relevant areas include:

- The temporary `declarativeNetRequest` rules used to relax framing headers.
- The scroll-sync content script and its `postMessage` protocol.
- Extension permissions and host access.
- Any way a previewed page could escape the viewer or influence extension settings.
