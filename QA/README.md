# SwarmIt Browser checks

[SwarmIt desktop](../.github/workflows/checks.yml) runs on pushes to `main`, PRs and manual dispatch. Use test profiles. No live accounts, passwords, cookies or chat history required.

## Run from the repository root

Use Python 3.10+ and Node.js 20+. On Windows, `py -3` can replace `python`.

```sh
cd SwarmItBrowser
python -m unittest discover -v
node test_ui.cjs
node test_extension.cjs
node test_percent.cjs
node test_desk.cjs
cd ..
```

Four system tests skip outside Windows. Linux vault tests mock DPAPI. Windows tests exercise system data protection, display enumeration, COM and taskbar resource cleanup. A separate test compiles the host from a clean Windows directory copy.

## Demos and UI tests

```sh
python QA/compare_build.py
python QA/demo_build.py
npm ci --prefix QA
cd QA
npx playwright install chromium
npm test
```

With Chrome or Chromium installed, skip browser installation and set `SWARMIT_TEST_BROWSER` to its absolute executable path. Screenshots go to `QA/output`. Playwright intercepts requests to a virtual address to serve files.

| File | Coverage |
|---|---|
| `usage_checks.cjs` | Collapsed and full sidebar, Russian and English layouts, inline and popup reset tooltips, hidden copies, new replies, cancellation, errors, editor replacement and chat changes. Local checks may use only anonymized fragments without chat content or identifiers. |
| `relay_checks.cjs` | Three local chats, addressing, drafts, simulated Codex and GitHub, restart during dispatch and SHA acceptance, rejection of changed conversations or generations |
| `board_checks.cjs`, `board_sidebar_checks.cjs`, `profile_search_checks.cjs` | Six screen sizes, three stacked panels, local shell isolation, right margin, hover and shortcut changes, pages of 4 and 6 profiles, live status, flags, limits, shortcuts, Codex page selection and focus through 128 task updates |
| `compare_checks.cjs` | Mode changes, draft transfer, copying and header placement at five desktop sizes |
| `native_checks.cjs` | Mock WebView2 messages, six slots at 2560 × 1440 and 100%, 125%, 150% scaling, column collapse, space release, sizes and commands |
| `groups_checks.cjs` | Two windows sharing state, concurrent slot choice, reselection preserving roles and replacement confirmation |
| `checkdemo.cjs` | Chrome grid editor, slot swaps, moves between two desktops and available height |
| `layout_checks.cjs` | One to six chats in two modes at 2560 × 1440, 1366 × 768 and 930 × 640. Height, width, scrolling, collapse and full-screen return |

`Preview` contains three standalone outputs. `SwarmIt-Layout.html` compares two sizes. `SwarmIt-Prototype.html` shows groups and separate windows. `SwarmIt-Grid-Demo.html` opens the grid editor. Replies are fictional. Real sites control text dimensions.

### Board limit snapshots

Full accepts optional `limits` per `roster` profile. `limits.short` and `limits.week` carry `remaining` (0–100), window `label` and `resetAt` when available. `updatedAt`, `staleAt` and `resetAt` use UTC Unix seconds. Without `staleAt` both shell and manager expire readings an hour after `updatedAt`. The current broker sends saved readings and measurement time.

## Live panel transfer on Windows

On Windows x64 with .NET Framework 4.8 and WebView2 Runtime, run from the repository root.

```sh
python QA/webview_smoke.py
```

The script builds a temporary test EXE from `Windows/SwarmDesk.cs` and `QA/PaneSmoke.cs`. Two WinForms windows take turns hosting one local WebView2. Check parent, visibility, bounds, focus forwarding, text after two moves and absence of repeat navigation. No user profiles open. Full also checks collapsed-panel reads and two consecutive confirmations of the final answer. A virtual host mapping tests one exchange between two local WebView2 pages.

Two board panels then open different local fixtures. Check session isolation, one-profile extension attachment, expand and return, visible and hidden panel detachment and return without navigation or loss of drafts, scroll or sessionStorage, renaming, sign-in hints and two excerpts with profile names sent to a test queue handler.

`SwarmItBrowser/test_queue_integration.py` uses the manager HTTP interface and isolated Python fixtures in place of a model. It verifies stdin and cancellation of queued work without Codex CLI or sign-in.

[Manual Windows checks](../Docs/REVIEW.md#manual-windows-1011-x64-checks) still cover provider sign-in, real typing, file upload, virtual desktop transfers and monitor changes.

Windows CI runs `QA/launcher_smoke.py` on a packaged EXE copy with a test `%LOCALAPPDATA%\PolkaProfiles`. Check database, browser and group migration into `profiles`, source preservation, restart and WebView2 launch from new storage.

[Results.txt](Results.txt) covers the original 2.1 archive. See [Actions](https://github.com/rullina/swarmitbrowser/actions) for current results.

## SwarmIt Multi

From the root run `python QA/browser_checks.py`. With QA dependencies installed run `node QA/board_checks.cjs --browser-only` and `node QA/manager_multi.cjs`. Set `SWARMIT_TEST_BROWSER` to Chrome if skipping Playwright’s browser.

On Windows x64 with WebView2 and the CI version of PyInstaller, run in order.

```sh
python QA/webview_smoke.py --browser-only
python QA/windows_build.py --browser-only
python QA/launcher_smoke.py --browser-only
```

`browser_edition.py` rebuilds `QA/output/browser-source` from the application resource list. In Python, JS, HTML and CSS mark Full-only blocks with standalone `@full-only` and `@end-full` comments. Never nest them. The C# copy defines `BROWSER_ONLY`. Multi ships only the compiled host. Keep new integrations in Full and test their absence in Multi.

## ChatGPT extension

Both Windows builds run `QA/chatgpt_extension.py` during packaging. For source runs execute `python QA/chatgpt_extension.py` once from the root. The unpacked copy lives in ignored `SwarmItBrowser/chatgpt-extension`. Close profiles and move the old folder outside the project before updating.

The script pins version, Chrome Web Store URL and archive SHA-256. Before updating verify publisher, permissions, version and ID `hehggadaopoacecdllhhajmbjkdcmajg`. Packaging checks the archive hash and CRX3 header public key. Chromium uses the same `key` in the unpacked manifest to preserve the ID. On Windows `QA/launcher_smoke.py` checks background startup under this ID and communication with the local SWARM IT extension in a clean profile. Account connection and permission grants remain manual.

## English desktop labels

Add `--english-labels` when packaging Full or Multi for Windows. Omit it to keep Russian. The option translates the packaged manager, board, groups where available, SwarmDesk captions and extension metadata. Native startup, backup, recovery and taskbar messages follow the packaged manager language. Source templates and installed copies stay unchanged.

Run `python QA/check_desktop_labels.py` after staging Multi with `python QA/browser_checks.py`. Keep `QA/desktop_labels.json` in sync with visible template text. A missing translation stops the English build. Keep IDs, form values, call signs, native host messages and saved defaults stable. Use ISO dates for English examples.
