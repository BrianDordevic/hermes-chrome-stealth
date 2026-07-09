# hermes-chrome-stealth

A Chrome extension plus a small launch-flag patch that reduce common
automation/fingerprint tells (`navigator.webdriver`, empty plugin lists,
missing `chrome.runtime`, software-renderer WebGL strings, static canvas/audio
fingerprints) for a real Chrome browser driven by
[Hermes](https://github.com/) via CDP.

## What this is not

This is not parity with a patched-engine anti-detect browser (e.g. Camoufox,
a Firefox fork with fingerprint spoofing compiled into the engine). A Chrome
extension can only inject JavaScript into the page — it cannot touch anything
at the CDP protocol level (e.g. tells from however the CDP client attaches to
the browser). Treat this as raising the floor, not closing every gap.

## Layout

```
extension/
  manifest.json     # MV3, content script world:MAIN, run_at:document_start
  stealth.js         # the property/prototype overrides
browser_connect.patch  # diff for hermes-agent's hermes_cli/browser_connect.py
APPLY_PATCH.md          # how to reapply the patch after `hermes update` resets it
verify/NOTES.md         # manual verification checklist
```

## Install

1. `chrome://extensions` → enable Developer mode → "Load unpacked" → select
   `extension/`.
2. Apply `browser_connect.patch` to `hermes_cli/browser_connect.py` in your
   `hermes-agent` checkout (see `APPLY_PATCH.md` — this needs reapplying after
   every `hermes update`, since that command hard-resets the repo).

## What the patch changes

- Points Chrome's `--user-data-dir` at your real Chrome profile instead of an
  isolated automation-only profile.
- Adds `--disable-blink-features=AutomationControlled`.

See `verify/NOTES.md` for how to confirm it's working.
