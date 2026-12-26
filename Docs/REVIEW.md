# SwarmIt 2.1 review

Line numbers refer to SwarmIt-Browser-Handoff.zip in Original. Use the named modules and functions for 2.1. Severity reflects risks to data and owner workflows. Review covered safeguards, code and reproducible checks. No security certification or live authentication test.

## Critical

| Original locations | Risk | Change |
|---|---|---|
| identity.py 100–108, 136–160, 174 | Read or parse errors could overwrite real settings with an empty object | Read both files first. Stop startup on errors. Each replacement is individually atomic. |
| identity.py 177–222, polka.py 429–436, 447–469, 628–662 | Full copies ignored file failures and carried Chrome and extension state. Late extension failure could leave a row without a directory. | Create clean directories with manager settings and optional Bookmarks only. Report extension setup failures separately. |
| vault.py 58–72, 326–392, ui/ui.js 930–934 | Plaintext fallback outside Windows. Broadcast could change a matching site and login in another profile. | Require DPAPI for secrets. Removed broadcast and cross-profile vault copying. |
| polka.py 507–544, 617–640, 733–755 | Ambiguous import fields could leak sensitive data through exported notes | Validate format by line. Exclude notes and start URLs from exports. |
| polka.py 178–204, 675–685, 830–843, ui/ui.js 649–669 | Premature shutdown success allowed relaunch in an occupied directory | Verify manager ownership, directory, wait result and current PID. Report refusal in UI. |

## Medium

| Original locations | Finding and resolution |
|---|---|
| usage.py 82–129, 132–149, 176–186, 310–348 | Separate preparation, active binding and recent contact. Use separate directories and verify Origin with LOCAL_BINDING. Validate loopback route, exact Host, Origin, body type and size. |
| extension/autofill.js 5–42, 189–224 | Autofill trusted changing sign-in pages. Removed the script and extension password API in 2.1. No automatic single OTP, six-field or React/Next.js setter input. |
| usage.py 276–288, extension/worker.js 105–115 | Last-tab status could overwrite another unread reply. Store by profile and tab. Closing clears only that tab’s signal. |
| extension/chat_status.js 49–104, 121–122 | Polling missed short generations or mistook sign-in navigation for completion. Added DOM observation, completion confirmation and focus checks. |
| extension/manifest.json 26–41, extension/watch.js 3–27, extension/parse.js 3–27 | In-page navigation and wording changes could hide limits. Updated route and percentage heuristics with 24 synthetic examples. |
| polka.py 46–75, 124–134, 293–298, 321–348 | Separate engine selection and SQLite access. Read in a regular transaction. Track launches and changes by revision. |
| ui/ui.js 272–291, 337–345, 433–436, 1314–1323, 1435–1437 | Stale replies could redraw lists and retain hidden selections. Allow one active refresh, repeat after changes and clear hidden targets. |
| taskbar.py 82–99, 158–166, 183–194, 205–266 | Improved title lookup, HWND replacement, COM handling and cleanup. Original SetOverlayIcon slot 18 was correct. Check PID and HRESULT, reapply overlays and release icons and GDI objects. |

## Minor

- ui/ui.js 87–114 and polka.py 901–902 now align favicon updates with image policy. The local icon and bottom hexagon reflect status.
- ui/mascots.js 211–237, 266–288 recognizes Russian country names and standalone UK, GB and CA. Flags reflect proxy labels. Actual geolocation remains unverified.
- ui/ui.js 148–150, 683–693, 974–976, 1426–1433 improves window switching, dates with years and keyboard handling outside inputs.
- ui/ui.css 142, 266, 333, 774–779 improves narrow widths. Updated DOM mocks and UI checks in test_ui.cjs 5–13, 55–56, 73–76 and test_extension.cjs 19.

## Fixes and limits

**Profiles.** See polka.py `Profiles.save`, `bulk_import` and `run`, and identity.py `_read_json` and `apply_chrome_identity`. `copy_full_profile` is unused. Each copy starts with its own UID and empty session. Sign into GitHub separately. Windows may hide locks, especially after external profile launches. Close Chrome before updating. Failure between JSON writes remains possible. Back up corrupt Preferences or Local State before removal.

**Shutdown.** `browser_runtime.py` → `stop_profile_process` sends WM_CLOSE to visible manager-owned windows on Windows and waits up to five seconds for the main process. Chrome manages children. Some child PIDs may remain. Manually close unrelated, orphaned or unresponsive processes. Verify separately on Windows.

**Channels.** The manager uses a random local port, panel secret and Origin checks. The extension uses 127.0.0.1:38746 with only `/profile`, `/chat_status` and `/snapshot`. In usage.py, `extension_origin`, `_binding_profile`, `prepare` and `ReceiverHandler` derive the expected unpacked extension ID from its path and check binding, Origin and profile state. Two browsers using the same extension folder share its ID. Normal creation avoids this. Manual directory reuse and data-root copying fall outside guarantees. Loopback cannot isolate programs running as the same Windows user. Existing folders update file by file, manifest last. Files and SQLite lack a shared transaction.

**Installation.** Chromium and Chrome for Testing support `--load-extension`. Standard Chrome 137+ requires normal installation. Never bypass restrictions. Paths containing commas skip the option. For existing Chrome prepare the folder in **Limits** (“Лимитах”), install once and verify connection. New profiles may use current, owner-maintained Chrome for Testing. Compact windows use `--app` only for allowed HTTPS chats. Direct launches of sign-in, IP checks, GitHub, metrics and arbitrary sites use normal windows. Restore a regular window for the address bar or extensions.

**Vault.** See vault.py `backup`, `restore` and `apply`. Windows DPAPI protects passwords and TOTP keys. Logins, sites and notes remain plaintext in the database. The .swarm archive has outer DPAPI protection. Restore only into the original UID’s empty vault under the same Windows user environment. Treat profile JSON with names and proxy addresses as private. The app does not clear Windows clipboard history. Local TOTP supports SHA1, six digits and 30 seconds.

**Status.** chat_state.py aggregates tabs. While running, unread persists until read or tab closure. Restart loses in-memory state. Extension messages exclude conversations. Visibility and focus only approximate reading. Codex page limits describe that page alone. No universal ChatGPT model meter exists here. Claude and Gemini use manual percentages.

**Structure.** browser_runtime.py handles processes, win_windows.py the OS, workspaces.py layouts, characters.py characters, chat_state.py status and rooms.py group launch. Client modules include ui/refresh.js, ui/status.js, ui/layouts.js and ui/vault.js. Next extract bulk parsing and HTTP transport from polka.py, and profile forms and row selection from ui/ui.js. Preserve test contracts and one state source.

**Groups.** Windows/SwarmDesk.cs separates the trusted local shell from independent site WebView2 instances. Only the local virtual page gets the host message handler. Custom buttons only copy text to the system clipboard. desk/slots.js keeps slot numbers stable through collapse. The host versions both windows’ layouts. Atlas matches published names, inserts portraits locally and returns a short node status. Page code can access the matched portrait. No browser comments are published.

[Chromium IDs](https://chromium.googlesource.com/chromium/src/+/main/components/crx_file/id_util.cc) · [Microsoft SetOverlayIcon](https://learn.microsoft.com/windows/win32/api/shobjidl_core/nf-shobjidl_core-itaskbarlist3-setoverlayicon) · [MoveWindowToDesktop](https://learn.microsoft.com/windows/win32/api/shobjidl_core/nf-shobjidl_core-ivirtualdesktopmanager-movewindowtodesktop) · [WebView2](https://learn.microsoft.com/microsoft-edge/webview2/)

## Roadmap

Proposals after sign-in and window verification on the target PC. None shipped in this build.

| Priority | Feature | Acceptance |
|---|---|---|
| P0 | One-click diagnostics | Show engine version, folder access, last event, proxy state and exact failure reason without reading chats |
| P0 | Resume chat | Store the last protected chat link only with owner permission. Warn on account changes. |
| P0 | Second desktop | Remember its ID after manual placement. Offer the current desktop if missing. |
| P1 | Layout snapshot | Restore slots and proportions in one action after rearrangement |
| P1 | Owner decisions | Cycle through **Waiting for owner** (“ЖДУ”) and completed replies with one key while preserving the grid |
| P1 | Identity check | Compare current worker, Atlas worker and recipient before transfer. Never suggest transfer for ambiguous names. |
| P1 | Local usage log | Show hourly and daily remaining quota changes, gaps and sources |
| P2 | Quiet sound | One brief group notification for clustered completions with a cooldown |
| P2 | Screen sharing | Hide content, account names and proxies by shortcut while retaining statuses |
| P2 | Memory and inactive panels | Show group cost. Warn about drafts and require confirmation before unloading. |

<a id="ручная-проверка-на-windows-1011-x64"></a>
## Manual Windows 10/11 x64 checks

- [ ] Use a test data directory and backup. Verify Python 3.10+, Chrome, WebView2 and .NET 4.8. Run README.txt commands with all three Windows checks unskipped.
- [ ] Test a proxy profile in regular and compact windows. Check screen bounds at 100%, 125% and 150%.
- [ ] Create separate sets of 15 and 16 empty profiles. Check Пашка and Тейта, portraits, unique initials and call sign persistence across restarts.
- [ ] Start ten temporary Chromium or CfT profiles concurrently. Test manual Chrome connection in two profiles. Verify contact, independent percentages and persistent disablement.
- [ ] Copy a closed template with bookmarks to an empty profile. Verify no transferred login or vault. Busy profiles and damaged test JSON must never report false success.
- [ ] Test refusal with a Chrome dialog, then normal shutdown. Check remaining processes in Task Manager. Preserve neighboring and manually launched windows.
- [ ] Open two reply tabs and read one. Check counter, bottom hexagon, minimized and grouped taskbar status, monitor change, Explorer restart and stable USER/GDI counts.
- [ ] Use synthetic data only. Check DPAPI, local TOTP, backup and restore to the same empty vault. Reject other UIDs, populated vaults and damaged archives.
- [ ] Start one profile first via Start-Groups.cmd. Test actual sign-in, restart, focus, paste and upload. Try standard Chrome for restricted sign-in. Never transfer session files.
- [ ] Open both groups. Move the second with Win+Tab. Collapse each 3 × 2 slot in turn. Neighbors stay fixed and expansion restores dimensions.
- [ ] Type 123456 into site input, role editor and settings dialog. Test 1–6 with frame focus. Use buffer 1 for two characters. Verify text, no automatic send and preserved input.
- [ ] Check cross-group draft moves, a full group, canceled replacement, concurrent role edits and Atlas return. Test temporary HTTPS links and settings commands while preserving the original conversation.
- [ ] Verify published Atlas name and node matches. Never treat outages or layout changes as reliable signals. Test handoff in a local journal fixture.
