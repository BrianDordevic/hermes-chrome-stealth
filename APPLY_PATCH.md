# Reapplying the stealth patch after `hermes update`

`hermes update` hard-resets `~/.hermes/hermes-agent` to `origin/main`, which
drops the edits this setup depends on in `hermes_cli/browser_connect.py`. The
extension itself (`~/.hermes/chrome-stealth/extension/`) lives outside that
repo and survives updates untouched — only the Python file needs reapplying.

## After every `hermes update`, run:

```bash
cd ~/.hermes/hermes-agent
patch -p1 < ~/.hermes/chrome-stealth/browser_connect.patch
```

If that fails (upstream changed the surrounding code), open
`hermes_cli/browser_connect.py` and manually recreate the blocks between the
`HERMES-STEALTH-PATCH-BEGIN/END` markers using `browser_connect.patch` as
reference. Four things changed from upstream:

1. `DEFAULT_BROWSER_CDP_PORT` is `9223`, not `9222`. On this host, `9222` is
   also the default for a separate, unrelated local tool ("upwork-mcp")
   pointed at a *different* Chrome profile — whichever process wins the
   port race is silently the one CDP talks to. A dedicated port avoids that
   collision entirely. If you ever see Hermes's browser tools acting on an
   unexpected window/profile, check for a port collision first.
2. `chrome_debug_data_dir()` points at `~/Library/Application Support/Google/Chrome-Hermes`
   — a **copy** of the real profile, not the real profile itself, and not the
   old isolated `~/.hermes/chrome-debug` automation profile either. See "Why
   a copy, not the real profile" below — this is load-bearing, not a style
   choice.
3. `_chrome_debug_args()` adds `--disable-blink-features=AutomationControlled`.
4. A `_verify_stealth_setup()` function runs after every launch and logs a
   warning (never blocks) if the port isn't actually serving the expected
   profile, or if the extension isn't active there. Advisory only.

## Why a copy, not the real profile

Chrome refuses to open the remote-debugging port at all if `--user-data-dir`
resolves to what it detects as the OS default profile location
(`~/Library/Application Support/Google/Chrome` on macOS) — this is a
deliberate Chrome security measure against exactly what CDP automation would
otherwise let happen (any local script silently attaching to your real,
logged-in browser). The fix used here: a one-time full copy of the real
profile into a differently-named folder (`Chrome-Hermes`), which Chrome does
not recognize as "the default," so remote debugging is allowed there.

Real cookies/logins survive the copy fine. Chrome's extension-settings are
protected by a device+path-bound integrity check and get reset on copy — so
after making a fresh copy, the stealth extension needs one more manual
"Load unpacked" pass in the new profile (same steps as initial setup, see
README.md). Nothing else needs reinstalling for Hermes's purposes.

If you ever need to refresh `Chrome-Hermes` from the real profile again
(e.g. to pick up new real-profile cookies), repeat:

```bash
pkill -9 -f 'Google Chrome'   # both profiles must be fully closed first
ditto '/Users/openclaw/Library/Application Support/Google/Chrome' \
      '/Users/openclaw/Library/Application Support/Google/Chrome-Hermes'
```

then redo the "Load unpacked" step once more — the copy will reset it again
every time.

## Noise to ignore in the logs

`~/Library/Application Support/Google/Chrome-Hermes/launch-stderr.log` will
show repeated `errSecInteractionNotAllowed` Keychain errors when Chrome is
launched from a non-interactive SSH session. This looks alarming but did not
turn out to be the actual blocker in testing — the "port never opens" symptom
was fully explained by the default-directory restriction above, and once
that was fixed, launches worked cleanly over SSH despite these log lines
still appearing. Treat them as noise unless you have concrete evidence
otherwise.
