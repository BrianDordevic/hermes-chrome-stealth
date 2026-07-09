# hermes-chrome-stealth

A Chrome extension plus a launch-flag patch that reduce common
automation/fingerprint tells (`navigator.webdriver`, empty plugin lists,
software-renderer WebGL strings, static canvas/audio fingerprints) for a real
Chrome browser driven by [Hermes](https://github.com/) via CDP.

## What this is not

This is not parity with a patched-engine anti-detect browser (e.g. Camoufox,
a Firefox fork with fingerprint spoofing compiled into the engine). A Chrome
extension can only inject JavaScript into the page — it cannot touch anything
at the CDP protocol level (e.g. tells from however the CDP client attaches to
the browser). Treat this as raising the floor, not closing every gap.

## Layout

```
extension/
  manifest.json          # MV3, content script world:MAIN, run_at:document_start
  stealth.js              # the property/prototype overrides
browser_connect.patch     # diff for hermes-agent's hermes_cli/browser_connect.py
APPLY_PATCH.md             # how to reapply the patch after `hermes update` resets it, plus real gotchas hit while building this
verify/NOTES.md            # manual verification checklist
```

## Install

1. Chrome refuses to open its remote-debugging port on what it detects as
   your OS-default profile directory (a deliberate Chrome security measure).
   So: make a one-time full copy of the real profile into a differently-named
   folder, e.g.:
   ```bash
   pkill -9 -f 'Google Chrome'   # profile must not be open elsewhere during the copy
   ditto '~/Library/Application Support/Google/Chrome' \
         '~/Library/Application Support/Google/Chrome-Hermes'
   ```
   Real cookies/logins survive this copy. Installed extensions do not — see
   step 2.
2. Launch Chrome against that new profile, then in it: `chrome://extensions`
   → enable Developer mode → "Load unpacked" → select `extension/`.
3. Apply `browser_connect.patch` to `hermes_cli/browser_connect.py` in your
   `hermes-agent` checkout (see `APPLY_PATCH.md` — this needs reapplying after
   every `hermes update`, since that command hard-resets the repo).

## What the patch changes

- Points Chrome's `--user-data-dir` at the copied profile (not the real one,
  not the old isolated automation-only profile — see APPLY_PATCH.md for why).
- Uses a dedicated CDP port (9223) instead of the common default 9222, to
  avoid colliding with any other local tool that defaults to it.
- Adds `--disable-blink-features=AutomationControlled`.
- Adds an advisory (warn-only, never blocking) check after each launch that
  confirms the port is actually serving the expected profile with the
  extension active.

See `verify/NOTES.md` for how to confirm it's working, and `APPLY_PATCH.md`
for the real gotchas hit while setting this up (profile-copy integrity reset,
Chrome's default-directory block, port collisions).
