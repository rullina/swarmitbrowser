# English controls and messages

Use Ctrl+F to find a label, shortcut or error. Each table groups labels by source location. Its link opens the original text at the reviewed revision. Repeated labels may share one entry. Slashes separate alternatives or related labels on one line.

With English as the browser UI language, the extension popup, side panel, new tab, page badge and sign-in panel use English. Other browser languages retain Russian. Profile names, notes and saved templates keep their original text.

[Windows packages built with English labels](../QA/README.md#english-desktop-labels) use English for the manager, board and group controls. The interface translates known manager errors, quota messages and host notices. SwarmDesk uses English window titles, prompts and dialog labels. System buttons follow Windows. Unfamiliar messages, stored roles, call signs, dates and imported Atlas data can still appear in Russian. Browser extension pages continue to follow the browser language.

This companion covers the six HTML templates and runtime controls and diagnostics. It leaves the installed interface, profile data and input formats unchanged. For setup and recovery, see the [Windows guide](../SwarmItBrowser/README.txt).

Use **YYYY-MM-DD** for an unambiguous subscription date. Local month examples below explain the display. The parser accepts local month abbreviations and ISO dates. Preserve the exact name placeholder in the copy editor.

## Find a screen

- [Manager](#manager-navigation) · [Profile](#profile-editor) · [Vault](#vault) · [Proxies](#proxy-editor) · [Import](#import) · [Settings](#settings-and-help)
- [Board](#board-toolbar) · [Downloads](#downloads) · [Chat bridge](#chat-bridge) · [Hotkeys](#hotkeys-and-sound) · [Codex](#codex-tasks)
- [Groups](#chat-groups) · [Extension](#extension-popup) · [Side panel](#extension-side-panel) · [New tab](#extension-new-tab)
- [Manager actions](#manager-screens) · [Mascots](#mascots-and-profile-files) · [Window grids](#grid-editor) · [Board controls](#board-status-and-controls) · [Group actions](#group-controls-and-atlas) · [Windows host](#windows-host)
- [Bridge routing](#chat-bridge-routing) · [Chat safeguards](#chat-page-safeguards) · [Copy buttons](#template-editor) · [Sign-in](#website-sign-in)
- [Runtime messages](#runtime-messages) · [Recovery](#backup-and-recovery) · [Vault errors](#vault-and-authenticator) · [Handoff](#github-handoff) · [Codex and Sol](#codex-and-sol)

### Manager navigation

[Source · index.html](https://github.com/rullina/swarmitbrowser/blob/fccf815552287346d92e4fddb72b548a04d68ea5/SwarmItBrowser/ui/index.html#L6-L54)

| Line | English |
|---:|---|
| 6 | SWARM IT · Manager |
| 18 | Navigation |
| 19 | All profiles / SwarmIt Browser · All profiles |
| 22 | Open profiles / Open |
| 23 | Proxies |
| 24 | Templates |
| 25 | Archive |
| 28 | How to use SwarmIt |
| 36 | Sections |
| 37 | All |
| 45 | Arrange separate windows (G) / Windows |
| 46 | Add multiple profiles (I) / Import |
| 47 | Local authenticator |
| 50 | Type the first letter of a call sign and press Enter to switch to its window / Search profiles / Search profiles… |
| 52 | Export a backup of the profile list (JSON) / Export |
| 53 | Settings and Help |
| 54 | New |

### Board access and profile filters

[Source · index.html](https://github.com/rullina/swarmitbrowser/blob/fccf815552287346d92e4fddb72b548a04d68ea5/SwarmItBrowser/ui/index.html#L59-L100)

| Line | English |
|---:|---|
| 59 | Manager disconnected. Close this window and restart SwarmIt Browser. |
| 63 | Multi-profile browser · Profiles in one window / Open board |
| 65 | Open two WebView2 groups / Groups |
| 67 | Profiles |
| 69 | 5 h > 20% |
| 70 | Paused / ≤10% |
| 72 | Up to 3 days |
| 74 | Five-hour average |
| 76 | Arrange windows |
| 77 | Select a profile by remaining quota (J) / Available profile |
| 80 | Dismiss board startup error |
| 88 | Expires soon |
| 90 | 0 rows |
| 95 | Sort |
| 96 | Default order |
| 97 | Newest first |
| 98 | By launch time |
| 99 | By name |
| 100 | By subscription |

### Proxy check and first profile

[Source · index.html](https://github.com/rullina/swarmitbrowser/blob/fccf815552287346d92e4fddb72b548a04d68ea5/SwarmItBrowser/ui/index.html#L107-L145)

| Line | English |
|---:|---|
| 107 | Check sends one HTTPS request to api64.ipify.org through the selected proxy. Name the proxy US or Germany, for example, to add a flag automatically. |
| 111 | Loading profiles… |
| 116 | Add your first proxy |
| 117 | Save a proxy, then create a template with a GitHub account. |
| 119 | Add proxy |
| 121 | Create without a template |
| 128 | Select all |
| 129 | Name |
| 130 | Subscription |
| 131 | Note |
| 133 | Extension |
| 134 | Actions |
| 144 | Show all profiles |
| 145 | Create GitHub template |

### Profile editor

[Source · index.html](https://github.com/rullina/swarmitbrowser/blob/fccf815552287346d92e4fddb72b548a04d68ea5/SwarmItBrowser/ui/index.html#L154-L239)

| Line | English |
|---:|---|
| 154 | New profile |
| 155 | Close |
| 159 | Choose portrait |
| 162 | Mascot |
| 163 | Color / By call sign |
| 165 | Change appearance |
| 169 | Portraits |
| 171 | Profile name |
| 172 | Browser |
| 176 | required |
| 177 | Saved proxy / Enter address manually |
| 179 | Proxy type |
| 180 | Proxy address |
| 184 | Add proxy authentication |
| 186 | Proxy username |
| 187 | Proxy password |
| 194 | Website sign-in · Optional |
| 196 | Website |
| 198 | Username / Email |
| 199 | Password |
| 206 | Subscribed until / 22 December in local format or 2026-12-22 |
| 209 | Calendar / Choose subscription date |
| 213 | Group / Optional |
| 214 | Model / account |
| 217 | Tags / Comma-separated |
| 218 | Business |
| 220 | Home page |
| 221 | Open GitHub from the manager |
| 223 | The shared window uses the selected template’s session, vault and proxy. Links opened inside a chat stay in that chat’s profile. |
| 227 | Choose a template with an account |
| 232 | Transfer bookmarks |
| 233 | The profile gets an empty vault and a separate ChatGPT session. Any existing link to the GitHub window remains. |
| 238 | Cancel |
| 239 | Create |

### Subscription dates

[Source · index.html](https://github.com/rullina/swarmitbrowser/blob/fccf815552287346d92e4fddb72b548a04d68ea5/SwarmItBrowser/ui/index.html#L252-L263)

| Line | English |
|---:|---|
| 252 | Choose a date |
| 253 | Or enter tag text / Example — 22 December in local format |
| 255 | +7 days |
| 256 | +14 days |
| 257 | +30 days |
| 258 | Clear |
| 263 | Save |

### Vault

[Source · index.html](https://github.com/rullina/swarmitbrowser/blob/fccf815552287346d92e4fddb72b548a04d68ea5/SwarmItBrowser/ui/index.html#L271-L304)

| Line | English |
|---:|---|
| 271 | Usernames and passwords |
| 276 | Vault backup |
| 277 | DPAPI ties the backup to your Windows account. Restore only into the same profile’s empty vault. Deleting that profile prevents recovery. |
| 278 | Save backup |
| 279 | Restore |
| 284 | Add sign-in |
| 298 | Optional 2FA / TOTP key to generate a six-digit code here |
| 299 | JBSWY3DPEHPK3PXP or otpauth://… |
| 301 | Note (optional) / 2FA / recovery email |
| 304 | Save sign-in |

### Proxy editor

[Source · index.html](https://github.com/rullina/swarmitbrowser/blob/fccf815552287346d92e4fddb72b548a04d68ea5/SwarmItBrowser/ui/index.html#L315-L332)

| Line | English |
|---:|---|
| 315 | New proxy |
| 319 | For example, US or Germany |
| 321 | Connection |
| 323 | Protocol |
| 324 | Host and port |
| 326 | You can paste an address with its scheme. For an authenticated proxy, fill in both fields below. |
| 331 | Remove saved credentials |
| 332 | Credentials saved. Leave both fields empty to keep them. |

### Quota and extension setup

[Source · index.html](https://github.com/rullina/swarmitbrowser/blob/fccf815552287346d92e4fddb72b548a04d68ea5/SwarmItBrowser/ui/index.html#L347-L392)

| Line | English |
|---:|---|
| 347 | Profile extension |
| 354 | Open the ChatGPT sidebar showing remaining quota. Refresh reads the open page without sending messages. |
| 359 | Refresh from ChatGPT |
| 360 | Codex limits |
| 364 | SWARM IT diagnostics |
| 366 | Extension in a separate browser window |
| 367 | Bundled Chrome for Testing and Chromium load the extension automatically. Connect it here for a separate profile in standard Chrome or Edge. |
| 368 | Prepare or repair extension |
| 369 | Open extension folder |
| 370 | Extension folder / Copy |
| 372 | Click Prepare extension and copy the path. |
| 373 | In this profile’s window, open / → Enable Developer mode → Load unpacked. |
| 374 | Choose this profile’s extension folder. |
| 376 | Stop receiving data |
| 380 | Enter remaining quota manually |
| 383 | 5 hours, % / No data |
| 384 | Week, % |
| 386 | Save remaining quota |
| 390 | Gemini and Claude · Manual |
| 392 | Enter the remaining percentage. Clear the field to remove the reading. |

### Settings and Help

[Source · index.html](https://github.com/rullina/swarmitbrowser/blob/fccf815552287346d92e4fddb72b548a04d68ea5/SwarmItBrowser/ui/index.html#L408-L434)

| Line | English |
|---:|---|
| 408 | How SWARM IT works |
| 413 | Load ChatGPT by OpenAI in separate windows |
| 414 | For Chromium and Chrome for Testing. The extension can read and change site data. Open it from the extensions menu and confirm the connection. Takes effect next time profiles start. |
| 416 | Compact chat windows without an address bar |
| 417 | Applies the next time ChatGPT, Claude or Gemini starts. Turn this off and restart the profile to see tabs and extension buttons. |
| 418 | Meme mode · Twitch / xQc |
| 419 | Multi-profile browser and separate windows |
| 420 | Board opens 1–6 profiles in one window. Drag panels by the dots. Click a name to rename it. Click ↗ beside a profile on the left to move its page to a separate window without reloading. Close the window to return the page. |
| 421 | Select profiles and click Windows. Drag a cell by the dots or use Alt+Arrow on its handle. Edit labels in the grid. Click ↗ to focus the window. On Windows 11 its border briefly turns amber. |
| 422 | For a second virtual desktop, press Win+Tab and move at least one window there. Switch with Win+Ctrl+← or →. Windows may require manual moves. |
| 423 | Shortcuts |
| 424 | Call signs are assigned automatically. Type the first letter (for example, Cyrillic Es) in Search and press Enter to switch to the open window. Archived profiles reserve their call signs. |
| 425 | Outside forms, use `/` to search, `G` for grids, `J` to choose a profile, `I` to import and `N` for a new profile. |
| 426 | Extension and sign-in |
| 428 | The board and extension read explicit remaining quotas in ChatGPT. Codex limits from the usage page appear separately. |
| 430 | Add a username and password below an HTTPS address on the board. Click Username or Password to copy that field from the selected entry. Manage vault entries with the key button on the profile row. |
| 431 | Data folder |
| 434 | Got it |

### Window grids

[Source · index.html](https://github.com/rullina/swarmitbrowser/blob/fccf815552287346d92e4fddb72b548a04d68ea5/SwarmItBrowser/ui/index.html#L439-L464)

| Line | English |
|---:|---|
| 439 | Window grids |
| 440 | Saved grids |
| 445 | Grid name |
| 446 | Grid template |
| 447 | Auto |
| 450 | Focus |
| 452 | + Second desktop |
| 456 | Add profile |
| 457 | Drag ⠿ to swap windows |
| 458 | Delete grid |
| 463 | Undo arrangement |
| 464 | Save as new |

### Bulk actions

[Source · index.html](https://github.com/rullina/swarmitbrowser/blob/fccf815552287346d92e4fddb72b548a04d68ea5/SwarmItBrowser/ui/index.html#L472-L482)

| Line | English |
|---:|---|
| 472 | Selected · 0 |
| 473 | Add to grid |
| 474 | ▶ Open |
| 475 | ■ Stop |
| 476 | 💤 Sleep for 5 h |
| 477 | ☀ Wake |
| 478 | 🌐 Proxies |
| 479 | 📅 Subscription |
| 480 | 🎲 Mascots |
| 482 | Clear selection |

### Import

[Source · index.html](https://github.com/rullina/swarmitbrowser/blob/fccf815552287346d92e4fddb72b548a04d68ea5/SwarmItBrowser/ui/index.html#L489-L528)

| Line | English |
|---:|---|
| 489 | Bulk profile import / Up to 50 profiles with separate folders and vaults |
| 493 | Browser for separate windows |
| 495 | Sign-in site |
| 496 | Default subscription / 22 December in local format or 2027-01-20 |
| 498 | Profile tags |
| 499 | Create characters without sign-ins |
| 500 | Set size / 15 profiles · through Tony / 16 profiles · including Jarvis |
| 501 | One account per line. Use `email:password`, `email:password:2FA_key` or `email:password\|22` followed by the local December abbreviation. |
| 504 | 📂 Load .txt file |
| 505 | The manager processes data locally |
| 507 | Sample lines use `email:password`, `email:password:2FA_key` and `email:password\|25` followed by the local December abbreviation. |
| 509 | Specify the blank profile count or add a list. |
| 511 | Assign to proxies / Round-robin across selected proxies |
| 517 | Bookmarks from a closed profile |
| 518 | Blank profiles |
| 520 | Profile count without a list |
| 528 | Create profiles |

### Templates and proxy changes

[Source · index.html](https://github.com/rullina/swarmitbrowser/blob/fccf815552287346d92e4fddb72b548a04d68ea5/SwarmItBrowser/ui/index.html#L535-L556)

| Line | English |
|---:|---|
| 535 | Template with an account |
| 539 | Template profile |
| 540 | A GitHub template shares bookmarks, tags and a link to its window. Its vault stays in the template. Selecting a regular profile also copies its vault entries. |
| 544 | Choose |
| 551 | Change proxy for selected profiles |
| 553 | Choose a proxy |
| 554 | Applies to every closed profile in the selection. |
| 556 | Apply |

### Local authenticator

[Source · index.html](https://github.com/rullina/swarmitbrowser/blob/fccf815552287346d92e4fddb72b548a04d68ea5/SwarmItBrowser/ui/index.html#L563-L576)

| Line | English |
|---:|---|
| 563 | Local 2FA authenticator / Works offline. Keys never go to 2fa.live. |
| 567 | Paste a Base32 key or link |
| 573 | Seconds until code changes |
| 574 | 30 s |
| 576 | Copy code |

### Board toolbar

[Source · board.html](https://github.com/rullina/swarmitbrowser/blob/fccf815552287346d92e4fddb72b548a04d68ea5/SwarmItBrowser/desk/board.html#L6-L55)

| Line | English |
|---:|---|
| 6 | SWARM IT · Multi-profile browser |
| 18 | Expand profile sidebar / Profile sidebar |
| 20 | Board |
| 21 | Board hotkeys |
| 23 | Codex mode |
| 26 | Clear page selection |
| 28 | Chat bridge |
| 29 | Codex tasks |
| 31 | Downloads |
| 39 | Panels on the board |
| 40 | One profile |
| 41 | Two panels |
| 42 | Three stacked panels |
| 43 | Four panels |
| 44 | Six panels |
| 47 | Previous page |
| 49 | Next page |
| 52 | Window |
| 53 | Minimize window |
| 54 | Restore window |
| 55 | Close window |

### Downloads

[Source · board.html](https://github.com/rullina/swarmitbrowser/blob/fccf815552287346d92e4fddb72b548a04d68ea5/SwarmItBrowser/desk/board.html#L60-L64)

| Line | English |
|---:|---|
| 60 | Clear list and keep files on disk / Clear list |
| 63 | Recent downloads will appear here |
| 64 | Drag a file or click to copy |

### Handoff alerts

[Source · board.html](https://github.com/rullina/swarmitbrowser/blob/fccf815552287346d92e4fddb72b548a04d68ea5/SwarmItBrowser/desk/board.html#L68-L77)

| Line | English |
|---:|---|
| 68 | Five-hour quota running low |
| 72 | Remaining percentage of the five-hour quota |
| 73 | You can prepare a handoff |
| 75 | Next alert |
| 76 | Go to task |
| 77 | Hide until the next request |

### Chat bridge

[Source · board.html](https://github.com/rullina/swarmitbrowser/blob/fccf815552287346d92e4fddb72b548a04d68ea5/SwarmItBrowser/desk/board.html#L81-L126)

| Line | English |
|---:|---|
| 81 | Orchestrator |
| 82 | Worker |
| 83 | Handoff stage |
| 84 | Final · 15% |
| 85 | Preliminary · 20–30% |
| 87 | Model assistance |
| 88 | SWARM IT + Sol on error |
| 89 | SWARM IT only |
| 90 | Sol routes |
| 92 | Bridge mode |
| 93 | Vodonos v1 · Team |
| 94 | Assignment |
| 95 | Return reply |
| 96 | Change orchestrator |
| 98 | Verify sign-in and the model catalog without a paid request / Check Codex |
| 99 | Sign in to Codex |
| 100 | Write JSON to GitHub |
| 101 | Read with token |
| 105 | GitHub repository |
| 106 | Working branch |
| 108 | GitHub link / GitHub · Issue or PR link (optional) |
| 109 | Write an assignment or get the reply from chat / Message between chats |
| 112 | Draft summary |
| 117 | Prepare prompt |
| 118 | Get reply |
| 119 | Check packet |
| 120 | Check GitHub |
| 121 | Insert draft |
| 122 | Send and wait |
| 123 | Stop waiting |
| 124 | Collect replies |
| 125 | Next round |
| 126 | Confirm change |

### Profiles, notes and Atlas

[Source · board.html](https://github.com/rullina/swarmitbrowser/blob/fccf815552287346d92e4fddb72b548a04d68ea5/SwarmItBrowser/desk/board.html#L133-L181)

| Line | English |
|---:|---|
| 133 | Find a profile |
| 135 | Notes / Notes mode · Hover over a mascot |
| 137 | Board pages |
| 138 | Profile not found |
| 157 | Write a note… |
| 160 | Separate windows |
| 163 | Opening profiles… |
| 166 | Swipe left to close |
| 167 | Kvartal 01 · Atlas Live |
| 168 | Refresh / Close · Esc |
| 174 | Try again |
| 177 | Kvartal 01 Atlas Live |
| 181 | Done |

### Hotkeys and sound

[Source · board.html](https://github.com/rullina/swarmitbrowser/blob/fccf815552287346d92e4fddb72b548a04d68ea5/SwarmItBrowser/desk/board.html#L182-L195)

| Line | English |
|---:|---|
| 182 | Protected area on the right |
| 183 | px |
| 186 | Sound when a reply is ready |
| 189 | Sound below 25% of the five-hour quota |
| 193 | Choose an action and press the key or combination you want. |
| 195 | Restore default shortcuts |

### Codex tasks

[Source · board.html](https://github.com/rullina/swarmitbrowser/blob/fccf815552287346d92e4fddb72b548a04d68ea5/SwarmItBrowser/desk/board.html#L200-L234)

| Line | English |
|---:|---|
| 200 | One task per line. Codex CLI runs in read-only mode. |
| 201 | For example, list the open questions / Tasks |
| 203 | Review the text before sending |
| 204 | Each line runs separately for each page. Remove personal data. |
| 208 | Concurrent tasks |
| 210 | Run |
| 215 | Queue |
| 216 | Task status |
| 217 | In progress |
| 218 | Errors |
| 219 | Canceled |
| 221 | Clear completed tasks |
| 234 | Show in File Explorer |

### Page controls and sign-in

[Source · board.html](https://github.com/rullina/swarmitbrowser/blob/fccf815552287346d92e4fddb72b548a04d68ea5/SwarmItBrowser/desk/board.html#L254-L286)

| Line | English |
|---:|---|
| 254 | Page controls |
| 256 | Address |
| 258 | Drag · Alt+Arrow |
| 260 | Back |
| 261 | Forward |
| 263 | Home |
| 264 | Sign in |
| 265 | Extensions |
| 266 | Detach panel with current chat |
| 267 | Close temporary window |
| 268 | Expand |
| 274 | Select multiple pages for Codex |
| 275 | Read this page for Codex |
| 278 | Sign-in panel |
| 279 | Account |
| 280 | Username |
| 282 | Add username and password / Username and password |
| 283 | Hide sign-in panel |
| 286 | Copy 2FA code |

### Chat groups

[Source · desk.html](https://github.com/rullina/swarmitbrowser/blob/fccf815552287346d92e4fddb72b548a04d68ea5/SwarmItBrowser/desk/desk.html#L6-L34)

| Line | English |
|---:|---|
| 6 | SwarmIt · Two groups |
| 11 | Interactive prototype / A · One window / B · Chrome windows |
| 13 | Pros and cons |
| 17 | Group 1 / Group 2 |
| 21 | Go to worker |
| 25 | ＋ Chat |
| 28 | Go to worker · Needs your input |
| 34 | 1–6 · Switch   A · Atlas   Esc · Back / Demo · Drafts stay here |

### Extension popup

[Source · popup.html](https://github.com/rullina/swarmitbrowser/blob/fccf815552287346d92e4fddb72b548a04d68ea5/SwarmItBrowser/extension/popup.html#L11-L38)

| Line | English |
|---:|---|
| 11 | Profile |
| 16 | Quick links |
| 22 | Check IP |
| 30 | Checking connection… |
| 31 | Use the key button in SwarmIt to access passwords and 2FA. |
| 34 | 📌 Open side panel |
| 38 | Show badge on pages |

### Extension side panel

[Source · sidepanel.html](https://github.com/rullina/swarmitbrowser/blob/fccf815552287346d92e4fddb72b548a04d68ea5/SwarmItBrowser/extension/sidepanel.html#L5-L53)

| Line | English |
|---:|---|
| 5 | SwarmIt Browser · Panel |
| 18 | Customize |
| 19 | Up to four buttons. Use `{имя}` for the name. Leave a line blank to remove a button. |
| 20 | Copy with Ctrl+C |
| 24 | Quick start |
| 33 | My IP |
| 38 | ChatGPT limits |
| 41 | Short / Remaining short-term quota |
| 42 | wk / Remaining weekly quota |
| 53 | Badge on pages |

### Extension new tab

[Source · newtab.html](https://github.com/rullina/swarmitbrowser/blob/fccf815552287346d92e4fddb72b548a04d68ea5/SwarmItBrowser/extension/newtab.html#L5-L33)

| Line | English |
|---:|---|
| 5 | New tab · SwarmIt |
| 21 | Limits |
| 29 | 5 hours |
| 30 | Remaining five-hour quota |
| 33 | Week |

## Runtime messages

Braces mark values supplied by the application. Verify the branch and commit on GitHub before retrying an uncertain handoff.

### Profile manager

[Source · polka.py](https://github.com/rullina/swarmitbrowser/blob/fccf815552287346d92e4fddb72b548a04d68ea5/SwarmItBrowser/polka.py#L58-L1513)

| Line | English |
|---:|---|
| 58 | Close all windows for this profile and wait for the browser to exit. |
| 115 | Check the length and characters in the form fields. |
| 118, 535 | Complete all required fields. |
| 124 | Enter up to 10 tags of up to 36 characters each. |
| 129 | Separate tags with commas. |
| 137 | Use host:port, for example proxy.example.com:8080. |
| 139 | Enter the proxy address separately from its credentials. |
| 155 | Use a port from 1 to 65535. |
| 169 | Use an https:// or http:// address without credentials, or leave it blank. |
| 210 | Could not safely read the bookmarks file. |
| 360 | Invalid profile number. |
| 363 | Profile folder unavailable. |
| 370 | Profile missing. Refresh the list. |
| 372 | Profile changed. Close the form and refresh the list. |
| 485 | Select the template again. |
| 488 | Template unavailable. Close its windows and select it again. |
| 506, 703 | Selected browser is not installed. |
| 509 | You can copy settings and bookmarks. Sign in to sites separately. |
| 513 | Only new profiles can use a template. |
| 527, 628 | Restore the profile from the archive first. |
| 548 | Copy the profile to change browsers. |
| 553 | GitHub template changed. Select it again. |
| 593 | Enter both username and password or leave both blank. |
| 608, 1138 | Name already in use. Check the archive too. |
| 621 | Template link changed. Check profile settings. |
| 626 | GitHub template changed. Refresh the list and select it again. |
| 631 | Browser missing. Install it or copy the profile for a different browser. |
| 634 | Missing profile folder. Check local data. |
| 644 | Could not update Chrome settings. Check file locks, Preferences and Local State. |
| 676 | Browser exited immediately. Close its background processes and check the installation. |
| 707 | Select at least one proxy for the import. |
| 715 | Choose one template. |
| 719 | This template transfers bookmarks only. |
| 723 | Invalid list text. |
| 729 | Unrecognized line {number}. Check separators, date and 2FA format. |
| 735 | Specify 1–50 blank profiles or supply a list. |
| 738 | Add up to 50 profiles at a time. |
| 754 | Invalid profile template. |
| 757 | Profile template missing. |
| 759 | Close the template profile and make sure it is outside the archive. |
| 843 | Select at least one profile. |
| 847 | Invalid profile numbers. |
| 887, 1209 | Invalid pause duration. |
| 912 | Unknown bulk command. |
| 948 | SWARM IT · Board |
| 961 | Board already open / Groups already open |
| 989 | Out of sync. See the accompanying error. |
| 1003 | Check tasks and agent count. |
| 1017 | Wait for Codex operations to finish. Cancel pending tasks in the queue if needed. |
| 1026 | Enable Codex mode on the board first. |
| 1079 | Profile unavailable. Refresh the board. |
| 1116 | Enter a password of up to 512 characters. |
| 1119 | Username already saved. Change its password in the profile manager. |
| 1133 | Profile changed. Retry the rename. |
| 1147 | Invalid command. |
| 1166 | Profile unavailable. |
| 1169 | Open ChatGPT on the board or in a profile window. |
| 1186 | Enter a whole percentage from 0 to 100. |
| 1192 | Choose a mode. |
| 1261 | No profile selected. |
| 1267 | Prepare this profile’s extension first. |
| 1286 | Select an archived profile with GitHub as its home page. |
| 1293 | Archive the profile first. |
| 1316 | Unknown command. |
| 1372 | Could not read data. |
| 1374 | Action failed. Check the browser, folder access and free disk space. |
| 1394 | This action is unavailable for this tab. |
| 1396 | Cannot access profile data. |
| 1417 | Install Chrome, Edge or Chromium in its standard location and restart SwarmIt Browser. |
| 1420 | Extract the entire archive. The extension folder is missing. |
| 1423 | Extract the entire archive. Interface files are missing from ui. |
| 1486 | SWARM IT · Backup created |
| 1490 | No local backups. |
| 1493 | Select a backup folder inside Backups. |
| 1494 | Restore the selected backup? Current data will be saved separately. |
| 1497 | Previous store saved at the displayed path. |
| 1498 | SWARM IT · Data restored |
| 1513 | Could not open the manager. Check the browser installation and local folder permissions. |

### Mascots and profile files

[Source · identity.py](https://github.com/rullina/swarmitbrowser/blob/fccf815552287346d92e4fddb72b548a04d68ea5/SwarmItBrowser/identity.py#L15-L185)

| Line | English |
|---:|---|
| 15 | Axolotl |
| 16 | Bunny |
| 17 | Capybara |
| 18 | Frog |
| 19 | Duckling |
| 20 | Penguin |
| 21 | Kitty |
| 22 | Fox cub |
| 23 | Panda |
| 24 | Raccoon |
| 25 | Shiba |
| 26 | Little owl |
| 27 | Teddy bear |
| 28 | Octopus |
| 29 | Hamster |
| 30 | Alpaca |
| 142 | Check the profile folder. |
| 148 | Could not read {path.name}. |
| 150 | Invalid format for {path.name}. |
| 185 | Profile folder in use. |

### Storage paths

[Source · app_paths.py](https://github.com/rullina/swarmitbrowser/blob/fccf815552287346d92e4fddb72b548a04d68ea5/SwarmItBrowser/app_paths.py#L16-L66)

| Line | English |
|---:|---|
| 16 | Could not determine LOCALAPPDATA. |
| 30 | Store missing after restore. Check the before-restore folder and Restore.cmd. |
| 38 | Choose an application folder outside the data store. |
| 66 | Extract the application to a separate folder outside the old profile store. |

### Backup and recovery

[Source · recovery.py](https://github.com/rullina/swarmitbrowser/blob/fccf815552287346d92e4fddb72b548a04d68ea5/SwarmItBrowser/recovery.py#L32-L174)

| Line | English |
|---:|---|
| 32 | Close the manager, board and profiles. Wait for SWARM IT to exit. |
| 39 | profiles.sqlite3 is missing from the store. |
| 45 | Profile database integrity check failed. |
| 48 | Invalid identifier in the profile database. |
| 51 | Missing profile folder. Original store preserved. |
| 54 | Close profile windows and wait for the browser to exit first. |
| 60 | Link or reparse point in the store. Copy canceled. |
| 83 | Unsupported file type in the store. |
| 91 | Backup corrupted or modified. |
| 94 | Backup contents differ from the original. |
| 119 | Choose a local backup. |
| 124 | Unknown backup format. |
| 135 | Close profile windows before restoring. |
| 174 | Could not verify the database backup. |

### Vault and authenticator

[Source · vault.py](https://github.com/rullina/swarmitbrowser/blob/fccf815552287346d92e4fddb72b548a04d68ea5/SwarmItBrowser/vault.py#L64-L348)

| Line | English |
|---:|---|
| 64 | The vault requires Windows DPAPI. |
| 72 | Cannot decrypt the secret. Another Windows user may have created it. |
| 86 | Supported TOTP settings are SHA1, six digits and a 30-second period. |
| 90 | Invalid 2FA key. Use Base32, for example JBSWY3DPEHPK3PXP. |
| 94 | Invalid Base32 length. |
| 102 | Enter the 2FA key. |
| 202 | Entry lacks DPAPI protection. |
| 206 | Vault empty. |
| 210 | Vault too large for this format. |
| 251 | No profile selected. |
| 255 | Profile missing. |
| 266 | Use a valid backup of the original profile, the same Windows account and an empty vault. |
| 274, 290, 304 | No entry selected. |
| 280, 333 | Entry missing. |
| 293 | No 2FA key for this entry. |
| 315 | Check password length. |
| 317 | Check 2FA key length. |
| 328 | Invalid entry. |
| 344 | Enter the password. |
| 348 | Unknown command. |

### Proxies

[Source · proxy_book.py](https://github.com/rullina/swarmitbrowser/blob/fccf815552287346d92e4fddb72b548a04d68ea5/SwarmItBrowser/proxy_book.py#L23-L189)

| Line | English |
|---:|---|
| 23 | curl missing. |
| 33 | No response within 12 seconds. |
| 35 | Could not start curl. |
| 39 | Proxy requires sign-in. Check the IP in the browser. |
| 41 | 5 · Proxy address unresolved / 7 · No connection / 28 · Timed out |
| 42 | 35 · TLS error / 60 · Certificate verification failed / 97 · SOCKS connection failed |
| 43 | Request failed through proxy. |
| 45 | The check service returned no IP. |
| 49 | Unexpected response from the service. |
| 58 | Proxy {number} |
| 98 | Could not open saved proxy credentials. |
| 106 | Check the proxy password. |
| 108 | Enter new credentials or remove the saved ones. |
| 113 | For a new address, reenter credentials or remove the saved ones. |
| 116 | Enter both proxy username and password. Maximum 255 bytes per field. |
| 118 | HTTP proxy usernames cannot contain a colon. |
| 122 | Storing a proxy password requires Windows DPAPI. |
| 126 | Select a saved proxy. |
| 129 | Proxy list changed. Reopen it. |
| 135 | First close every profile using this proxy. |
| 142 | Credentials already saved for this address. Edit them under Proxies. |
| 152 | Wait for the previous check to finish. |
| 170 | Proxy in use. Update linked profiles first, including archived profiles. |
| 189 | Name or address already in the list. |

### Desktop windows

[Source · win_windows.py](https://github.com/rullina/swarmitbrowser/blob/fccf815552287346d92e4fddb72b548a04d68ea5/SwarmItBrowser/win_windows.py#L175-L179)

| Line | English |
|---:|---|
| 175 | Primary / Monitor {i} · width × height |
| 177 | Current desktop |
| 179 | Current / Desktop |

### Window arrangements

[Source · workspaces.py](https://github.com/rullina/swarmitbrowser/blob/fccf815552287346d92e4fddb72b548a04d68ea5/SwarmItBrowser/workspaces.py#L52-L173)

| Line | English |
|---:|---|
| 52 | Choose a grid. |
| 58 | Check the template and displays. |
| 60 | Choose 1–100 profiles. |
| 64 | Select a monitor and desktop. |
| 70 | Check the grid cells. |
| 74 | Check for duplicate profiles and verify the desktop number. |
| 103 | Remove missing or archived profiles from the grid. |
| 114, 135 | Grid changed. Reopen it. |
| 124 | Primary |
| 125 | Current |
| 142 | Run SwarmIt on Windows 10 or 11 to manage windows. |
| 154 | Window unavailable. Check the desktop and start the profile from this panel. |
| 158 | Unknown grid command. |
| 168 | Select different available monitors or desktops. For a second desktop, open a window there via Win+Tab. |
| 173 | Cells too small. Use fewer windows or choose a second screen. |

### Board and groups

[Source · rooms.py](https://github.com/rullina/swarmitbrowser/blob/fccf815552287346d92e4fddb72b548a04d68ea5/SwarmItBrowser/rooms.py#L23-L80)

| Line | English |
|---:|---|
| 23 | Extract the full SwarmIt archive. Windows\SwarmDesk.exe is missing. |
| 31 | Extract the entire Windows folder. |
| 40, 41 | SwarmDesk build failed. Close groups and check .NET Framework 4.8 and write permissions. Run Windows\Build.cmd for diagnostics. |
| 43 | Windows\SwarmDesk.exe missing after build. |
| 65 | WebView2 board and groups require Windows x64. |
| 69 | Check the groups folder. |
| 74, 80 | Create at least one profile first. |

### Taskbar

[Source · taskbar.py](https://github.com/rullina/swarmitbrowser/blob/fccf815552287346d92e4fddb72b548a04d68ea5/SwarmItBrowser/taskbar.py#L194-L197)

| Line | English |
|---:|---|
| 194 | Limit reached or sign-in required |
| 195 | Sign-in required |
| 196 | Chat ready! |
| 197 | Generating reply |

### Usage readings

[Source · monitor.py](https://github.com/rullina/swarmitbrowser/blob/fccf815552287346d92e4fddb72b548a04d68ea5/SwarmItBrowser/monitor.py#L8-L87)

| Line | English |
|---:|---|
| 8 | Up to date / Refreshing |
| 9 | Last known data / Sign-in required |
| 10 | Source unavailable / Element missing |
| 11 | Extension disconnected / Read error |
| 12 | Switching accounts / Entered manually |
| 46 | Week / Hours |
| 87 | 5 h / Week |

### Usage input

[Source · usage.py](https://github.com/rullina/swarmitbrowser/blob/fccf815552287346d92e4fddb72b548a04d68ea5/SwarmItBrowser/usage.py#L165-L289)

| Line | English |
|---:|---|
| 165 | Check the extension folder. |
| 252, 275 | Profile unavailable. |
| 267 | No profile selected. |
| 281 | Enter whole percentages from 0 to 100. |
| 289 | Receiver unavailable. Close the second SwarmIt Browser window or enter values manually. |

### Extension diagnostics

[Source · extension_health.py](https://github.com/rullina/swarmitbrowser/blob/fccf815552287346d92e4fddb72b548a04d68ea5/SwarmItBrowser/extension_health.py#L36-L46)

| Line | English |
|---:|---|
| 36 | Receiver unavailable. Close the second manager. |
| 38 | Reception disabled in the manager. |
| 40 | Extension folder damaged. |
| 42 | Automatic loading cannot use paths containing commas. |
| 44 | No recent signal from the extension. |
| 46 | Check extension permissions in the browser. |

### GitHub handoff

[Source · handoff.py](https://github.com/rullina/swarmitbrowser/blob/fccf815552287346d92e4fddb72b548a04d68ea5/SwarmItBrowser/handoff.py#L15-L161)

| Line | English |
|---:|---|
| 15 | Check the swarmit-handoff/1 format. |
| 22 | Duplicate JSON field. |
| 28 | Maximum record size is 64 KiB. |
| 33 | Provide one UTF-8 JSON file. |
| 49 | Check stage and generation number. |
| 57 | Task IDs must be unique. |
| 63 | Supply the full code SHA and an issue or PR link for each task. |
| 83 | File or branch changed. Check GitHub before writing again. |
| 85 | GitHub HTTP {response.status}. Check the address, branch and contents access. |
| 87 | GitHub response too large. |
| 92 | No confirmation from GitHub. Check the file on the branch before retrying. |
| 105 | GitHub returned different file contents. |
| 111 | Check the GitHub token. |
| 117 | Supply OWNER/REPO, JSON and a token with Contents write access. |
| 120 | Check the working branch name. |
| 125 | Use a GitHub link with the full commit SHA for the handoff file. |
| 131 | JSON stage differs from the selected stage. |
| 134 | Check the previous GitHub record. |
| 140 | GitHub record changed. Nothing written. Check again. |
| 142 | This branch expects generation {generation}. |
| 153 | Check the latest commit on GitHub. |
| 161 | Commit created. Do not write again. Verify {commit} on GitHub. |

### Codex and Sol

[Source · orchestrator.py](https://github.com/rullina/swarmitbrowser/blob/fccf815552287346d92e4fddb72b548a04d68ea5/SwarmItBrowser/orchestrator.py#L81-L309)

| Line | English |
|---:|---|
| 81 | Other provider |
| 88 | Codex · {auth}. Sol Low is in the catalog. Parsing uses shared Codex authorization. |
| 91 | Codex · {auth}. Sol Low is missing from the catalog. SWARM IT only mode is available. |
| 98 | Codex CLI missing. SWARM IT only mode is available. |
| 106 | Update Codex CLI for Sol parsing or select SWARM IT only. |
| 115 | Codex found. Sign in through the system browser or select SWARM IT only. |
| 125 | Could not verify Codex App Server. You can continue without Sol. |
| 135 | Codex CLI missing. |
| 137 | Codex sign-in already started. |
| 145 | Sign-in unconfirmed. Check Codex and the system browser. |
| 153 | Install Codex CLI and run codex login. |
| 174 | Codex CLI missing. You can specify the recipient manually. |
| 176 | Wait for Sol to finish parsing. |
| 195 | Sol packet too large. Shorten the assignment. |
| 215 | Timed out after {timeout} seconds. |
| 217 | Codex returned no answer. Check codex login and model availability. |
| 220 | Codex returned an empty reply. |
| 258 | Check page excerpts. |
| 261 | Run at most 64 tasks at once, counting every page. |
| 263 | Clear completed tasks. The list holds up to 128. |
| 274 | Task already started or finished. |
| 300 | Could not start the task thread. Try again. |
| 309 | Could not start Codex CLI. |

### Extension identity

[Source · manifest.json](https://github.com/rullina/swarmitbrowser/blob/fccf815552287346d92e4fddb72b548a04d68ea5/SwarmItBrowser/extension/manifest.json#L3-L26)

| Line | English |
|---:|---|
| 3 | SwarmIt · Limits |
| 5 | Chat statuses, call sign, credentials for the current site and the ChatGPT 2FA code. |
| 26 | SwarmIt · Profile |

### Multi extension identity

[Source · browser_edition.py](https://github.com/rullina/swarmitbrowser/blob/fccf815552287346d92e4fddb72b548a04d68ea5/QA/browser_edition.py#L62)

| Line | English |
|---:|---|
| 62 | SwarmIt · Profile. Profile, credentials for the current site and 2FA. |

### Profile badge

[Source · badge.js](https://github.com/rullina/swarmitbrowser/blob/fccf815552287346d92e4fddb72b548a04d68ea5/SwarmItBrowser/extension/badge.js#L92-L94)

| Line | English |
|---:|---|
| 92 | Drag or click to collapse. |
| 94 | Collapse |

### New tab

[Source · newtab.js](https://github.com/rullina/swarmitbrowser/blob/fccf815552287346d92e4fddb72b548a04d68ea5/SwarmItBrowser/extension/newtab.js#L9-L29)

| Line | English |
|---:|---|
| 9, 15, 17 | Profile |
| 29 | 📅 Until the subscription date |

### Side panel

[Source · panel.js](https://github.com/rullina/swarmitbrowser/blob/fccf815552287346d92e4fddb72b548a04d68ea5/SwarmItBrowser/extension/panel.js#L23-L103)

| Line | English |
|---:|---|
| 23 | Profile |
| 24 | Until the subscription date |
| 28 | Source unavailable |
| 48 | Side panel unavailable |
| 69 | Connected · Profile call sign |
| 71 | Disconnected. Check the manager and extension binding. |
| 87 | Copy · Text preview |
| 91 | Copied |
| 92 | Press Ctrl+C |
| 103 | Changes were not saved. |

### Copy toolbar

[Source · ext.css](https://github.com/rullina/swarmitbrowser/blob/fccf815552287346d92e4fddb72b548a04d68ea5/SwarmItBrowser/extension/ext.css#L59)

| Line | English |
|---:|---|
| 59 | Clipboard |

### Template editor

[Source · prompts.js](https://github.com/rullina/swarmitbrowser/blob/fccf815552287346d92e4fddb72b548a04d68ea5/SwarmItBrowser/desk/prompts.js#L21-L30)

| Line | English |
|---:|---|
| 21 | Leave a line blank to remove the button. |
| 24 | Button number |
| 29 | ＋ Button |
| 30 | Save |

### Website sign-in

[Source · site_credentials.js](https://github.com/rullina/swarmitbrowser/blob/fccf815552287346d92e4fddb72b548a04d68ea5/SwarmItBrowser/extension/site_credentials.js#L36-L213)

| Line | English |
|---:|---|
| 36 | Sign in · SWARM IT |
| 41 | Account |
| 43 | Copy username |
| 44 | Copy password |
| 48 | Fill GitHub sign-in fields |
| 50 | Copy current code |
| 158 | Seconds remaining |
| 161 | 2FA · Refreshing… |
| 172 | 2FA · Retry |
| 191 | Fields filled. Confirm sign-in on GitHub. |
| 192 | Could not fill fields. Use the copy buttons. |
| 211 | Code copied / Password copied / Username copied |
| 213 | Copy failed. Try again. |

### Grid editor

[Source · layouts.js](https://github.com/rullina/swarmitbrowser/blob/fccf815552287346d92e4fddb72b548a04d68ea5/SwarmItBrowser/ui/layouts.js#L28-L297)

| Line | English |
|---:|---|
| 28 | Window |
| 30 | Worker / Orchestrator |
| 32 | Working grid |
| 40 | Open windows / All profiles |
| 41 | Selected profiles |
| 46 | Preview. Window placement requires Windows. |
| 67 | Unavailable / Closed / Open |
| 72 | 5 h |
| 73 | wk |
| 82 | Move · Alt+Arrow |
| 88 | Select another cell’s handle to swap. |
| 118 | Missing profile |
| 121 | Switch to window |
| 126 | Move to another desktop |
| 127 | Remove from grid |
| 132, 135 | Window label |
| 146 | Unavailable |
| 156 | Desktop / Windows |
| 157 | Monitor |
| 158 | Desktop |
| 178 | Add a profile or move a window from another desktop. |
| 184 | One desktop / + Second desktop |
| 190 | + Add profile |
| 210 | Open another grid without saving changes? |
| 235 | Choose two different desktops or monitors. If a desktop is missing, open a window there via Win+Tab and reopen Grids. |
| 261 | Grid saved. Profile names unchanged. |
| 267 | Delete this grid? Profiles will remain. |
| 274 | Start from this panel / Unresponsive window / Move via Win+Tab / Chrome resized the window |
| 276 | Profile |
| 279, 280 | Number of windows arranged |
| 286 | Windows restored / Windows that failed to return |
| 296, 297 | Close without saving the grid? |

### Status badges

[Source · status.js](https://github.com/rullina/swarmitbrowser/blob/fccf815552287346d92e4fddb72b548a04d68ea5/SwarmItBrowser/ui/status.js#L5-L118)

| Line | English |
|---:|---|
| 5 | Generating… |
| 6 | Ready! |
| 7 | Limit! |
| 8 | Sign-in required |
| 9 | Available |
| 13 | Cooking AI slop… / Slop ready · W / Limit · L / Kicked out / AFK |
| 53 | 🔴 Limit ({counts.limit}) · SwarmIt Browser |
| 57 | ({counts.done}) Ready · SwarmIt Browser |
| 60 | 🔑 Sign-in ({counts.login}) · SwarmIt Browser |
| 63 | ⚡ Working ({counts.generating}) · SwarmIt Browser |
| 72 | All profiles / Available |
| 96 | 🔴 {p.name} hit the limit! |
| 97 | 🔑 {p.name} needs ChatGPT sign-in |
| 116 | Browser |
| 118 | {p.name} · {label} · Go to profile window |

### Vault controls

[Source · vault.js](https://github.com/rullina/swarmitbrowser/blob/fccf815552287346d92e4fddb72b548a04d68ea5/SwarmItBrowser/ui/vault.js#L13-L246)

| Line | English |
|---:|---|
| 13 | Add sign-in |
| 15 | JBSWY3DPEHPK3PXP or otpauth://… |
| 35, 68 | 2FA {t.code} · {t.remaining} s |
| 55 | No saved sign-ins for this profile yet. |
| 74 | Username |
| 76 | Username copied |
| 77 | Clipboard unavailable. |
| 79 | Password |
| 85 | Password copied for the displayed account. |
| 96 | 2FA copied · {t.remaining} s |
| 101 | Edit |
| 104 | Edit sign-in |
| 109 | Leave blank to keep the current value. |
| 111 | 2FA saved. Leave blank to keep it. / JBSWY3DPEHPK3PXP or otpauth://… |
| 115 | Delete |
| 117 | Delete the sign-in for {c.site} ({c.login})? |
| 150 | Saved to vault. |
| 176 | {r.remaining} s |
| 202 | Copied! |
| 203 | Copy code |
| 231 | DPAPI protects the vault backup. Keep it separate from the profile. |
| 239 | Restore the selected profile’s empty vault? |
| 241 | Backup too large. |
| 246 | Number of entries restored |

### Board label

[Source · board.css](https://github.com/rullina/swarmitbrowser/blob/fccf815552287346d92e4fddb72b548a04d68ea5/SwarmItBrowser/desk/board.css#L147)

| Line | English |
|---:|---|
| 147 | On the board |

### Windows host

[Source · SwarmDesk.cs](https://github.com/rullina/swarmitbrowser/blob/fccf815552287346d92e4fddb72b548a04d68ea5/SwarmItBrowser/Windows/SwarmDesk.cs#L164-L1972)

| Line | English |
|---:|---|
| 164 | SwarmIt · Group |
| 199 | Action failed. Check group data. |
| 216 | ← Close temporary page and return to group |
| 227 | Link failed to open. Use a regular browser. |
| 359 | SWARM IT manager disconnected. |
| 604 | Shortcut in use by Windows. Choose another in board settings. |
| 637 | SWARM IT · Board |
| 679 | Board command failed. |
| 708 | Board failed to load. Check the desk folder and WebView2 Runtime. |
| 815 | No extensions connected |
| 816 | To manage tabs with ChatGPT, open a separate profile window and select Extensions → ChatGPT. Board and browser sign-ins are separate. Open a separate window? |
| 817 | Extensions |
| 837 | Enter an HTTPS or HTTP address. |
| 886 | Mode switch failed. Check the manager connection. |
| 894 | Confirm write to GitHub / Reading GitHub |
| 897 | GitHub token |
| 899 | Write / Read |
| 901 | Cancel |
| 904, 905 | Single-repository token · Contents Read and write for writes, Read for reads. For this operation only. |
| 908 | Action canceled. |
| 913 | Conversation changed. Check the address and retry. |
| 945 | Check the chat. No automatic retry. |
| 954 | Queue unavailable. |
| 979 | Profile |
| 980 | Check the page. Sign-in forms are unavailable. |
| 986 | Could not read pages. Select them again. |
| 1000 | WebView2 · Close window to return to board |
| 1126 | Could not refresh profiles. Check the manager connection. |
| 1135 | Could not open window. |
| 1143 | Profile name saved. |
| 1145 | Could not save profile name. |
| 1153 | Profile home address unavailable. |
| 1168 | Check the profile proxy. |
| 1190 | Extensions unavailable. Check WebView2 Runtime. |
| 1203 | Profile failed to open. Check WebView2 and the profile folder. |
| 1218 | SWARM IT · Limits (built in) |
| 1234 | Not loaded |
| 1242 | Extensions unavailable |
| 1268 | Could not add file to downloads. |
| 1279 | File moved, modified or deleted. |
| 1287 | File copied. Paste with Ctrl+V. |
| 1291 | File transfer failed. Try again. |
| 1317 | Page failed to load. Check the address and proxy. |
| 1326 | WebView2 error. Refresh the page. |
| 1356 | Could not open a new window. |
| 1405 | Vault unavailable. Check the manager connection. |
| 1438 | 2FA code copied / Username copied / Password copied |
| 1440 | Could not copy data. |
| 1449 | Add sign-in |
| 1452, 1459 | Username |
| 1453, 1460 | Password |
| 1455 | Save |
| 1456 | Cancel |
| 1468 | Page changed. Reopen sign-in. |
| 1475 | Saved to vault |
| 1477 | Could not save sign-in details. |
| 1625 | Orchestrator / Worker |
| 1651 | Another group changed the layout first. Repeat the action. |
| 1653 | Could not save groups. |
| 1707 | Copied |
| 1774 | Panel failed to start. Check WebView2 and the data folder. |
| 1788 | Could not open settings. |
| 1898 | Close both groups? Unsaved site drafts may be lost. Minimize a group to hide only that one. |
| 1923 | Install Microsoft Edge WebView2 Runtime and check the Windows folder. |
| 1939 | Board already open / Groups already open |
| 1941 | Open SWARM IT from the profile manager. |
| 1951 | SWARM IT failed to open. Check .NET Framework 4.8, WebView2 Runtime and application files. |
| 1972 | Open Groups from the SwarmIt manager. Check .NET Framework 4.8, WebView2 Runtime and group data. |

### Board status and controls

[Source · board.js](https://github.com/rullina/swarmitbrowser/blob/fccf815552287346d92e4fddb72b548a04d68ea5/SwarmItBrowser/desk/board.js#L42-L1784)

| Line | English |
|---:|---|
| 42 | Generating / Ready / Limit / Available / Sign-in required |
| 43 | Browser / Open / Loading / Closed / Load error |
| 73 | Could not save layout |
| 121 | Downloads · New download / Downloads |
| 175 | B / KB / MB / GB |
| 194 | Drag or copy |
| 195 | Copy file |
| 196 | Show in File Explorer |
| 276 | Short-term / Weekly |
| 297 | Five-hour quota remaining, as a percentage |
| 300 | Ready × count |
| 301 | Limit · ✓ |
| 315 | Could not save sound preference |
| 355 | Go to task |
| 357 | More |
| 376 | d / h / min |
| 377 | Resets in |
| 412 | Reset time |
| 419 | Hover over the limit in ChatGPT’s Usage menu. |
| 420 | No quota data |
| 421 | Stale data / Updated |
| 483, 556 | Note |
| 511 | Could not save note |
| 515 | Remove flag / Set flag |
| 572 | Open a separate window with the same session |
| 588 | Separate windows / Profiles / Page |
| 704 | {matches} of {total} |
| 919 | s |
| 920 | 2FA unavailable. Check the key. / 2FA · Refreshing… |
| 930 | Email code · Check this account’s inbox |
| 932 | 2FA · Open your authenticator app |
| 934 | 2FA · Check the method shown. For Authenticator app, open the app. |
| 943 | Five-hour quota unknown |
| 945 | Five-hour quota data stale |
| 950 | Five-hour quota remaining |
| 991 | Rename profile |
| 993 | Opening profile… |
| 995 | Address |
| 1002 | Not loaded / Extensions unavailable |
| 1003 | Extensions |
| 1037 | Select for Codex |
| 1047 | Username and password |
| 1050 | Loading… |
| 1051 | Vault available over HTTPS |
| 1055 | Back to board / Expand |
| 1072 | All profiles open separately / Create a profile in the manager |
| 1138 | Expand / Collapse the profile sidebar |
| 1193 | Opening Atlas… / Atlas is taking longer than usual |
| 1194 | Could not open Atlas |
| 1288 | Profile sidebar |
| 1289, 1376 | Previous page |
| 1290, 1377 | Next page |
| 1291 | Previous profile |
| 1292 | Next profile |
| 1293 | Profile flag |
| 1294, 1378 | Find profile |
| 1295 | Address bar |
| 1300 | Rename profile |
| 1301 | Expand or restore panel |
| 1302 | Three stacked panels |
| 1303 | Downloads |
| 1304 | Back in history |
| 1305 | Forward in history |
| 1306 | Refresh page |
| 1307 | Home |
| 1338 | Space |
| 1371 | Customize board hotkeys |
| 1372 | Open Atlas Live |
| 1375 | Close · Esc |
| 1380 | ↑ ↓ Select · Enter Open · Esc Clear |
| 1410 | Could not save hotkeys. |
| 1426, 1460 | Assign |
| 1432 | Press a shortcut for the selected action. Esc cancels recording. |
| 1444 | Shortcut already assigned |
| 1455 | Remove shortcut |
| 1526 | Restore window / Maximize window |
| 1597 | Send to Codex |
| 1599 | Send selected pages to Codex |
| 1613 | Pages did not respond. Select them again. |
| 1626 | Page changed. Select it again. |
| 1631 | Codex tasks |
| 1654 | Out of 64 |
| 1686 | Queued / In progress / Done / Error / Canceled |
| 1717 | Retry / Cancel |
| 1722 | No tasks with this status |
| 1767 | Enter a task. Maximum 1,024 characters per line. |
| 1771 | Run up to 64 tasks at once, counting all pages. |
| 1775 | Check empty page excerpts. |
| 1784 | Wait for the Codex operation to finish. |

### Group controls and Atlas

[Source · desk.js](https://github.com/rullina/swarmitbrowser/blob/fccf815552287346d92e4fddb72b548a04d68ea5/SwarmItBrowser/desk/desk.js#L19-L638)

| Line | English |
|---:|---|
| 19 | New reply / Chat reported a new reply |
| 20 | Generating / Chat is generating a reply |
| 21 | Limit / Chat reported an exhausted quota |
| 22 | Sign-in / Sign in to the service |
| 23 | Chat open / Waiting for input |
| 24 | No signal / Chat status unavailable |
| 27 | Needs your input / Handed off / In Atlas |
| 28 | Multiple / No match / No data |
| 29 | Stale / Unverified / Check ID |
| 57 | Legacy host label without observation time |
| 58 | Atlas match data unavailable |
| 60 | No matching cards. Observation time missing. |
| 64 | Observed in Atlas |
| 66 | Match data stale |
| 67 | Multiple cards found |
| 68 | No matching cards |
| 72 | Atlas node differs from the chat card’s configured node. |
| 75 | Result delivered / Handed off |
| 77 | Awaiting a decision or review under Needs your input / One card found |
| 101 | Needs your input |
| 103 | Back to chats · A / Atlas · A with pending count for this group |
| 106 | New replies |
| 108, 109 | Group number · Open chats out of total · New replies |
| 140 | Another group changed the layout. Choose the chat again. |
| 143 | All slots in this group are occupied. |
| 144 | Which chat should be replaced? The previous chat and its session remain available under ＋ Chat. |
| 177 | Destination group and slot |
| 205 | Chat layout |
| 208 | Auto · Occupied slots |
| 209 | Column · Up to three vertically |
| 210 | Three across · For wide screens |
| 211 | 2 × 2 · Four windows |
| 212 | 3 × 2 · Height only · Fixed column widths |
| 213 | 3 × 2 · Height and width · Widen tall chats only |
| 214 | Focus · Larger first chat |
| 220 | Collapse all |
| 223 | Selected text · Ctrl+C |
| 225 | Text to copy |
| 231 | Copy · Text preview |
| 233 | Copied |
| 242 | Copy buttons |
| 245 | Up to four buttons shared by both groups. Use the original placeholders for name, role, group and node. Leave unused lines empty. Never store secrets here. |
| 247 | Another group changed the buttons. Reopen settings. |
| 252, 473 | Who am I? |
| 254 | For example, M2 or issue-350 |
| 263 | Enter M0–M4 or an ID of up to 72 Latin letters, digits, hyphens and underscores. The saved node or an empty value follows. |
| 264 | Valid ID format / Will be saved as an ID / No manual node |
| 267 | The new link will be checked after saving and observing Atlas. |
| 278 | Slot changed. Choose where to open the chat. |
| 283 | Select slot |
| 285 | Replace named chat / Available |
| 296 | Another group changed this chat. Reopen the card. |
| 303 | Worker |
| 314 | Project role / Atlas node / Service |
| 315 | The clipboard button in the header copies text. Paste into chat with Ctrl+V. |
| 316 | Open chat / Save |
| 317 | Free slot |
| 325 | Add chat to slot / Add chat |
| 332 | From group / Collapsed / Open / Who am I? |
| 335 | Choose a character. Chats from another group move here. Click the name in a chat header to free its slot. |
| 340 | Opening settings / Back to chats |
| 343 | Group actions |
| 346 | Open ChatGPT settings |
| 347 | Back to chats |
| 348 | Copy buttons / Collapse all panels |
| 349 | Expand all in grid |
| 350 | Only visible ChatGPT panels in this group open settings. Account data stays unchanged. |
| 376 | Verify the worker and node code or issue number using the links under Needs your input. / No recent matches. See Atlas for questions and refresh. |
| 380 | Group and slot / Group without a slot |
| 401 | Open original |
| 402 | Needs your input |
| 404 | Kvartal 01 · Atlas |
| 406 | First shared project launch / Demo build / Room prototype / Model import / NPC behavior / Scene check / Localization / Plan review |
| 420 | This group has no questions for you. |
| 427 | ChatGPT settings / Account · Personalization · Notifications / Demo. Settings unchanged. / Return to chat |
| 432 | Draft… |
| 435 | Demo |
| 464 | Group slot |
| 465 | Move to group |
| 467, 469 | Expand in place |
| 478 | Alt+← or → changes the slot |
| 479 | Collapse |
| 480 | Restore grid / Expand |
| 491, 500 | Group |
| 494 | Drag to group |
| 497 | Separate windows keep Chrome sign-ins and extensions / Shared frame requires one separate sign-in per profile |
| 503 | Back to chats / Atlas |
| 507 | Grid |
| 508 | Group / Actions for the whole group |
| 521 | Which chat should open in this group? |
| 524 | ＋ Add chat |
| 531 | ＋ Chat |
| 539 | Desktop windows |
| 638 | Result delivered |

### Chat bridge routing

[Source · relay.js](https://github.com/rullina/swarmitbrowser/blob/fccf815552287346d92e4fddb72b548a04d68ea5/SwarmItBrowser/desk/relay.js#L11-L574)

| Line | English |
|---:|---|
| 11 | Expected one JSON packet. Check the Vodonos v1 format. |
| 13 | Supply a swarmit/1 packet with 1–5 assignments. |
| 18 | Each assignment needs id, to and text up to 6,000 characters. |
| 19 | Unknown recipient. Refresh the worker list. |
| 20 | Duplicate number or worker in the packet. |
| 56 | Use a GitHub link to .swarmit/handoff.json with the full commit SHA. |
| 125 | Write to GitHub / Check GitHub |
| 128 | Successor / Worker |
| 129 | GitHub · Link to .swarmit/handoff.json with SHA / Optional issue or PR link |
| 135 | Handoff prompt / Team prompt |
| 136 | Get JSON / Get link / Get reply |
| 139 | Next round / Close round |
| 141 | Verify acceptance / Collect replies |
| 142 | Route with Sol / Check packet |
| 144 | Prepare handoff |
| 145 | Insert summary / Insert prompt / Insert into chat / Insert draft |
| 148 | Send to team / Request acceptance / Send and wait |
| 154 | Could not read round state. Check chats before closing the round. |
| 155 | An open round remains. Open the same conversations and collect replies without sending. |
| 157 | Review the branch and JSON. Remove secrets and chat history. Writing requires a GitHub token in a separate window. |
| 158 | Choose an orchestrator. Open at least two existing ChatGPT conversations on one board. |
| 159 | Open two chatgpt.com/c/… conversations on this board. |
| 160 | Paste the link with the SHA and verify the GitHub record. Only a final record may go to the successor. |
| 161 | Check text and recipient. Inserting leaves sending to you. |
| 162 | Paste a Vodonos v1 packet. Parsing uses no model calls. |
| 163 | The check sends only a malformed packet and the worker list to Sol. Remove personal data. |
| 164 | Clicking the button sends text and the worker list to Sol. Check the data first. |
| 178, 180 | Choose… |
| 185 | Panels changed. Waiting stopped. Check messages already sent. |
| 199 | Have you reviewed sent messages? Once closed, this round cannot be recovered from the board. |
| 200 | Could not close round. Check board storage. |
| 212 | Summary edited. Review before inserting. |
| 222 | Stop waiting before closing the bridge. |
| 230, 470 | Stopped. |
| 234 | Waiting stopped. Check messages already sent. |
| 241 | No panel response. |
| 245, 452 | Route changed. |
| 250 | No reply. Check the chat before retrying. |
| 279 | Use a GitHub issue or PR link without extra parameters. |
| 290 | Prompt for the selected profile. Paste into chat, review and send. |
| 296 | Wait for the reply to finish. |
| 302 | Verify the address and click Check GitHub. |
| 304 | Request a brief reply, up to 11,000 characters. |
| 311 | Finish sign-in in the system browser. Wait up to three minutes. |
| 312 | Checking sign-in and the Codex catalog without running a model… |
| 321 | Could not verify the file version on GitHub. |
| 326 | Current GitHub record |
| 332 | Replace this version |
| 335, 336 | GitHub already has a record. Compare its generation and contents with your JSON above, select replacement and click Write to GitHub again. |
| 347 | Expected generation |
| 350 | Check the current record and select Replace this version first. |
| 355 | Wait for GitHub commit verification. Do not repeat the write. / Checking the file against GitHub… |
| 362 | Record address unconfirmed. |
| 366 | Expected generation shown. Check handoff history. |
| 367 | Selected stage differs from the GitHub stage. |
| 378 | GitHub · Generation and task count |
| 379 | Preliminary record. Role unchanged. / Verify the file, address and successor’s name before sending. |
| 384 | Give this prompt to the orchestrator. Check the reply. |
| 385 | Enter an assignment up to 11,000 characters or get the orchestrator’s reply. |
| 392 | Sol is checking recipients. Nothing sent to workers. |
| 395 | Sol could not determine a unique route. Specify the recipient manually. |
| 399 | Review every assignment. Send to team sends one message per listed worker. |
| 403, 415 | Shorten the summary before inserting. |
| 405, 417 | Draft in the indicated panel. Review and send in chat. |
| 410 | Enter a message. |
| 439 | Open the conversation. |
| 441 | One conversation is open in multiple profiles. Select distinct chats for the orchestrator and workers. |
| 454 | Could not save round state. Sending stopped. |
| 471 | Check the previous question. |
| 476 | Sending did not start. Check the draft. |
| 484 | Sent assignment missing. Check the chat manually. |
| 493 | No reply within 10 minutes. Check the chat. |
| 498 | Waiting for successor confirmation. The original orchestrator remains active. |
| 504 | No confirmation with the required SHA. Role unchanged. Check the reply and close the round. |
| 506 | Verify the generation and summary against GitHub. Confirm the transfer to the displayed profile. |
| 509 | Collecting replies. Sent assignments will not be repeated. |
| 510 | Waiting |
| 513 | Done |
| 514 | Check |
| 523 | Summary exceeds 11,000 characters. Shorten it before inserting. |
| 526 | Review the summary and insert it into the orchestrator chat. |
| 529 | Finish the previous round first. |
| 531 | Verify the final GitHub record first. |
| 534 | No assignments. |
| 538 | Checking availability of all recipients… |
| 549 | Reopen the original orchestrator conversation on the board. |
| 552 | Original conversation required. |
| 558 | Handoff data changed. Role unchanged. |
| 571 | Could not save role change. Check board storage. |
| 574 | New orchestrator shown. Previous assignments were not repeated. |

### Chat page safeguards

[Source · relay-page.js](https://github.com/rullina/swarmitbrowser/blob/fccf815552287346d92e4fddb72b548a04d68ea5/SwarmItBrowser/desk/relay-page.js#L6-L75)

| Line | English |
|---:|---|
| 6 | Open an existing ChatGPT conversation. |
| 11 | Resolve the open dialog or sign-in prompt and retry. |
| 14 | Wait for the answer to finish. |
| 17 | Editor unavailable. Check the page. |
| 29 | Remove attachments before sending. |
| 32 | Check message length. |
| 34 | Save or clear the existing draft and attachments. |
| 35 | Previous question number missing. |
| 38 | Editor changed. Check the draft. |
| 45 | Check the pasted text in chat. |
| 50 | Draft changed. Sending stopped. |
| 55 | Text inserted. Review it and send manually. |
| 62 | Question sequence changed. Check the conversation. |
| 64 | A different question appeared. Check the conversation. |
| 65 | Unknown action. |
| 68 | No completed reply found. |
| 75 | Reply exceeds 12,000 characters. Ask for a brief summary or a GitHub link. |

### Manager screens

[Source · ui.js](https://github.com/rullina/swarmitbrowser/blob/fccf815552287346d92e4fddb72b548a04d68ea5/SwarmItBrowser/ui/ui.js#L99-L1565)

| Line | English |
|---:|---|
| 99 | SwarmIt Browser disconnected. Restart the manager. |
| 101 | Panel session ended. Restart the manager. |
| 103 | Manager error. |
| 145 | Just now |
| 147 | {min} min ago |
| 149 | {hrs} h ago |
| 151 | Yesterday |
| 152 | {days} days ago |
| 205 | Hours and minutes / At least one minute |
| 246 | Selected count |
| 281 | Available profile |
| 282 | Select / No available profiles |
| 287 | No closed profiles available. / Whole swarm’s toast · L |
| 288 | Open |
| 305 | Add your first proxy / Add proxy / Proxies |
| 306 | Save a proxy, then create a template with a GitHub account. |
| 310 | Create GitHub template / Template |
| 311 | Proxy saved. You can add GitHub credentials to the template. |
| 315 | Create a board profile / Create from template / From template |
| 316 | The profile receives the proxy, bookmarks and access to the named GitHub window. |
| 320 | Choose a GitHub template / Open templates / Templates |
| 321 | Close the desired template window and click Create profile in its row. |
| 331 | Import / Import W |
| 332 | Code, bro |
| 334 | Five-hour average / Slop tank |
| 337 | GPT limits |
| 338 | ChatGPT limits and extension |
| 353 | Arrange windows |
| 368 | Search proxies / Search templates / Search profiles |
| 374 | New proxy |
| 375 | Create template / New / One more |
| 390 | All |
| 391 | Expires soon / About to drop |
| 438 | {rows.length} of {baseList.length} rows |
| 461 | No results |
| 462 | No templates |
| 463 | Archive empty |
| 464 | No open profiles / No matching profiles |
| 465 | Change the search query. |
| 466 | Create a template to set up a proxy and GitHub sign-in. |
| 467 | Click ▶ beside any profile. |
| 468 | Clear the filter or create a profile. |
| 484 | Select |
| 499, 621 | Restore |
| 505 | Stop browser / SKIP |
| 506 | Stop |
| 512, 513 | Open GitHub in template / Start |
| 525, 638 | Profile settings |
| 553 | Profile tags |
| 563 | Subscribed until {p.sub_date} · Click to edit / Set expiry date |
| 564 | Subscription / Set date |
| 584 | Click to check |
| 609, 619, 627 | Usernames, passwords and 2FA |
| 611 | Create profile from template / Create profile |
| 613 | Create multiple profiles from template |
| 614 | Template settings |
| 615 | Move to profiles |
| 616 | Permanently delete template |
| 620 | Make a copy from the archive |
| 623 | Move to GitHub templates |
| 625 | Delete permanently |
| 629 | GitHub · Template window / Open GitHub |
| 632 | ChatGPT limits and diagnostics |
| 634 | Wake profile / WAKE UP! / Sleep for 5 h / AFK for 5 h |
| 636 | Check IP in browser |
| 637 | Copy profile / Clone goblin |
| 639 | Archive |
| 652 | Permanently delete {p.name} and all profile data? |
| 658 | 💤 {p.name} asleep for 5 h and out of the queue / ☀ {p.name} back in action! |
| 669 | Check the GitHub template in profile settings. |
| 673 | Close the profile window manually and check Chrome prompts. |
| 676 | Opening GitHub in profile |
| 677 | Opening GitHub in window |
| 679 | Opening Codex limits |
| 681 | Started {p.name} |
| 682 | Profile {p.name} stopped |
| 683 | Opening api64.ipify.org |
| 684 | Profile archived |
| 685 | Profile moved to GitHub templates |
| 686 | Profile restored |
| 687 | Profile deleted |
| 689 | Record deleted. Folders remain. / Done |
| 727 | Subscription updated for {r.changed} profiles |
| 732 | Subscription date updated |
| 781 | Credentials saved for this proxy. |
| 782 | Every profile using this proxy will use these credentials. / Enter host and port. |
| 802 | New profile / Profile copy / Profile settings |
| 803 | New GitHub template / GitHub template settings |
| 804 | Create / Create copy / Save |
| 809 | In this profile |
| 842 | Character name |
| 858 | Enter address manually |
| 940 | Copy created with bookmarks / Blank profile created |
| 942 | Profile saved. Update the extension manually. |
| 943 | Template saved. Open GitHub from its row. |
| 944 | Profile created. Click Open board. |
| 945 | Profile created! / Changes saved |
| 960 | Working · IP {q.ip} · {q.ms} ms |
| 961 | Not checked yet |
| 966 | Proxy count |
| 970 | No results / Add your first proxy with + New proxy. |
| 981 | Profile count, saved credentials indicator and large group warning above eight uses |
| 983 | ✓ Working / ! Sign-in required / ✗ Error / Unchecked |
| 984 | Checking… |
| 987 | Check |
| 991 | Edit |
| 995 | Used by profiles / Delete |
| 999 | Delete proxy {q.label}? |
| 1012 | Proxy settings / New proxy |
| 1023 | Linked profile count. The address change applies to all of them. |
| 1047 | Proxy saved |
| 1058 | Wait for the current check. |
| 1063 | Proxy label, working status, IP and latency in ms, or failure reason |
| 1077 | Connected / Disconnected / Set up |
| 1078 | Extension |
| 1082 | Short-term / h / Week / wk |
| 1097 | Source unavailable |
| 1099 | Board / Extension / Manual input |
| 1103, 1109 | Reset |
| 1107 | ChatGPT limits · {p.name} · {note} |
| 1124 | ChatGPT by OpenAI · Open a separate window. Select Extensions → ChatGPT or press Ctrl+Shift+Period. Confirm the connection in the extension. |
| 1125 | ChatGPT automatic loading is disabled under Settings and Help. |
| 1126 | To control tabs through ChatGPT, install ChatGPT by OpenAI from the Chrome Web Store for this profile. |
| 1129 | Unconfirmed / Yes / No |
| 1130 | No manager response / Insufficient permissions / Page script unavailable |
| 1131 | SWARM IT connected / Open the profile to check the connection. |
| 1133 | Files ready |
| 1134 | Installed / Loaded / Enabled |
| 1135 | Permissions |
| 1136 | Page script / Background worker |
| 1137 | Last message / None |
| 1138 | Last error / None |
| 1143 | Codex · 5 h / Week |
| 1185 | Files updated. Restart the profile. For a manual installation, click Update in the extensions list. / Extension folder path shown below. |
| 1194 | Copied |
| 1195 | Copy |
| 1198 | Press Ctrl+C |
| 1208 | Reception disabled. |
| 1219 | Limits updated |
| 1229 | Template / Choose a template with an account |
| 1236 | No template |
| 1237 | Sign-in record count |
| 1284 | Blank profiles with unique call signs. Neither the login list nor the template is used. |
| 1292 | Rows to check · {valid.length}. The list takes priority over the number of blank profiles. |
| 1293 | Create {cc} profiles with the template account. |
| 1294 | Create {cc} blank copies with bookmarks. |
| 1295 | Blank profile count |
| 1296 | Specify the number of blank profiles or supply a list. |
| 1307 | First add at least one proxy under Proxies. |
| 1322 | Blank profiles |
| 1323 | Profile name and reminder to close it if running |
| 1359 | Select at least one proxy. |
| 1380 | Created / Import W · Number created, extensions ready and errors |
| 1400 | No closed profiles selected. |
| 1407 | Starting / Let’s go, chat! · Current number out of total |
| 1413 | Number started out of total. Check the listed failures. |
| 1416 | Done |
| 1419 | Number changed, skipped and needing an extension check |
| 1423 | Stopped |
| 1424 | 💤 Asleep for 5 h |
| 1425 | ☀ Awake |
| 1426 | 🎲 New mascots |
| 1428 | Archive the {selectedIds.size} selected profiles? |
| 1429 | Archived |
| 1433 | For {selectedIds.size} selected profiles |
| 1445 | Proxy changed |
| 1458 | List backup saved without passwords |
| 1472 | Opening… |
| 1476 | Board opens in a separate window. |
| 1481 | Open board |
| 1492 | Opening two WebView2 groups. Sign in to each profile on first launch. |
| 1509 | Window switching requires the Windows application. |
| 1523 | Refine the search or enter the first letter of the call sign. |
| 1524 | Window closed. |
| 1565 | Saved. ChatGPT limits unchanged. |
