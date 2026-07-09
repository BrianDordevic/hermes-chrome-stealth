# Reapplying the stealth patch after `hermes update`

`hermes update` hard-resets `~/.hermes/hermes-agent` to `origin/main`, which
drops the two-function edit this setup depends on in `hermes_cli/browser_connect.py`
(`chrome_debug_data_dir` + `_chrome_debug_args`). The extension itself
(`~/.hermes/chrome-stealth/extension/`) lives outside that repo and survives
updates untouched — only this one file needs reapplying.

## After every `hermes update`, run:

```bash
cd ~/.hermes/hermes-agent
patch -p1 < ~/.hermes/chrome-stealth/browser_connect.patch
```

If that fails (upstream changed the surrounding code), open
`hermes_cli/browser_connect.py`, find `def chrome_debug_data_dir()`, and
manually recreate the block between these markers using
`browser_connect.patch` as reference:

```
# --- HERMES-STEALTH-PATCH-BEGIN (see ~/.hermes/chrome-stealth/APPLY_PATCH.md) ---
def chrome_debug_data_dir() -> str:
    return os.path.expanduser("~/Library/Application Support/Google/Chrome")


def _chrome_debug_args(port: int) -> list[str]:
    return [
        f"--remote-debugging-port={port}",
        f"--user-data-dir={chrome_debug_data_dir()}",
        "--no-first-run",
        "--no-default-browser-check",
        "--disable-blink-features=AutomationControlled",
    ]
# --- HERMES-STEALTH-PATCH-END ---
```

That's the whole patch: two things changed from upstream —
1. `chrome_debug_data_dir()` points at the real Chrome profile
   (`~/Library/Application Support/Google/Chrome`) instead of the isolated
   `~/.hermes/chrome-debug` automation profile.
2. `_chrome_debug_args()` adds `--disable-blink-features=AutomationControlled`.

The extension itself does not need to be reinstalled after an update — it's
loaded into the Chrome profile itself (via `chrome://extensions` → Developer
mode → Load unpacked, done once), not via a command-line flag, so it persists
independently of anything in `~/.hermes/hermes-agent`.
