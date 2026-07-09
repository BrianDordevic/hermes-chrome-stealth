# Verifying the Chrome stealth setup

## 1. Extension is actually loaded
Open `chrome://extensions` in the real profile (Developer mode on) — "Hermes
Chrome Fingerprint Hardening" should show as enabled, no disabled/nag banner.

## 2. Property overrides land
Navigate to a bot-detection test page you trust (any of the well-known
"am I automated" test pages) via Hermes's normal `browser_*` tool path — not
the raw CDP escape hatch, since the point is testing the real driven browser.

Before this setup: expect `navigator.webdriver: true`, empty plugins, and
possibly a software-renderer WebGL string. After: `webdriver` should be
absent entirely (JSON.stringify drops it — that's correct, not a bug),
plugins non-empty (5 entries: PDF Viewer, Chrome PDF Viewer, Chromium PDF
Viewer, Microsoft Edge PDF Viewer, WebKit built-in PDF), WebGL vendor/renderer
plausible for a real Mac, canvas/audio hashes non-default.

Note: `window.chrome`/`chrome.runtime` is deliberately NOT patched (see
stealth.js comment) — an earlier version tried to and it broke Chrome's own
extension-bindings system badly enough to hang the whole browser on startup.
Don't re-add it without a much more careful approach.

## 3. Canvas/audio noise consistency
On one page load, read the canvas or audio fingerprint value twice — it must
be IDENTICAL both times (same SEED). Reload the page (new load, new SEED) —
the value should CHANGE. If it doesn't change on reload, the seed isn't
wired correctly; if it changes between the two same-load reads, the noise is
being re-randomized per-call, which is itself a tell — check `stealth.js`'s
module-level `SEED` is only computed once per script execution.

## 4. No regression to the CDP guard
Confirm `tools/browser_cdp_tool.py`'s block on `Runtime.evaluate` targeting
sensitive DOM content still triggers as expected — this setup doesn't touch
that file, but it's adjacent and cheap to re-check.

## 5. Honesty check
This setup does not, and cannot, address anything at the CDP protocol level
(e.g. tells from `agent-browser`'s own handshake with Chrome, if any exist).
It closes JS-observable, page-context tells plus one Blink-level flag. It is
not equivalent to a patched-engine approach like Camoufox — don't represent
it as full parity.
