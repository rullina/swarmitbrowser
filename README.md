# SWARM IT

Manage isolated Chrome, Edge and Chromium profiles on Windows 10/11 x64. View them on one board, launch separate windows or arrange chats in two WebView2 groups. Chrome and WebView2 store sign-ins separately.

![Six chats with demo data](Preview/SwarmIt-Workspace.png)

[English controls and messages](Docs/English-UI.md) lists labels, shortcuts and error messages by screen.

## Choose a build

Open a [SwarmIt desktop run](https://github.com/rullina/swarmitbrowser/actions/workflows/checks.yml) with the archive you need under **Artifacts**. GitHub keeps archives for seven days. Check the run summary for upload failures. A manual **Run workflow** succeeds only after both archives upload.

| Archive | Launch | Features |
|---|---|---|
| **SwarmIt-Multi-Windows-x64** | **SwarmItMulti.exe** | [Browser edition](Docs/MULTI.md) with isolated profiles, board, separate windows, extensions, vault and Atlas Live. Excludes the built-in orchestrator, Codex queue, chat bridge, groups and quota checks. |
| **SwarmIt-Windows-x64** | **SwarmItBrowser.exe** | Full edition with all features below. |

Extract each complete archive to its own folder. Both editions require a proxy per profile. Run one edition at a time.

## Start the full edition

1. Download **SwarmIt-Windows-x64** from **Artifacts** in a [SwarmIt desktop run](https://github.com/rullina/swarmitbrowser/actions/workflows/checks.yml) and extract it completely.
2. Double-click **SwarmItBrowser.exe**. Python and Chromium are included. New standalone profiles default to bundled Chromium with the SWARM IT extension. Existing profiles keep their selected browsers.
3. For the board and groups, install .NET Framework 4.8 and [WebView2 Runtime x64](https://developer.microsoft.com/microsoft-edge/webview2/). Select **Open board** or **Groups** in the manager.
4. To run from source, install Python 3.10+ and a supported browser, then run `SwarmItBrowser/Start.cmd`. Opening the board or groups builds `Windows\SwarmDesk.exe` if needed.

New profiles get a call sign. Leave the name blank to use the character’s short name, for example Papich for King Papich. Set a custom name now or later. A built-in character’s color follows the call sign in the manager and group headers and on the next Chrome launch. Changing the portrait preserves the color.

### Upgrade and restore

Close the manager, board, groups and all profiles before upgrading. Back up the old store separately. When moving from a portable build, copy its `profiles` folder beside the new EXE **before first launch**. If absent, the manager checks `%LOCALAPPDATA%\PolkaProfiles`. It preserves the originals and cannot discover arbitrary folders.

The full Windows build stores profiles in `%LOCALAPPDATA%\SwarmItBrowser\profiles`. Later builds use this automatically. The existing store takes priority. Folders never merge. Source runs keep data beside the program.

Close all windows and run **Backup.cmd** for a complete local backup. **Restore.cmd** offers the latest copy. To choose another, run `SwarmItBrowser.exe --restore "full path to backup folder"` in the application directory. Backups live in `Backups` beside the permanent store. Previous data stays in `before-restore-…`.

DPAPI protection is tied to the Windows user. Backups contain sensitive browser files and encryption does not cover the entire directory. Never publish it. Before upgrading an old schema the program separately backs up only the SQLite database. Keep the old build for rollback.

## Control tabs with ChatGPT

Both Windows builds include [ChatGPT by OpenAI](https://chromewebstore.google.com/detail/chatgpt/hehggadaopoacecdllhhajmbjkdcmajg). The manager loads it when a profile starts in a separate Chromium or Chrome for Testing window. It has broad access to pages, tabs and history. To disable automatic loading across profiles, open **Settings and Help** before launching a window. Manage existing store installations in the browser.

1. Click the puzzle icon on a board panel and confirm the browser launch for extensions. The WebView2 session stays on the board. Chromium may require a separate sign-in.
2. In the profile window, use **Extensions → ChatGPT** or **Ctrl+Shift+Period**. If compact mode is on, disable it in manager settings and restart the profile.
3. Follow OpenAI’s prompts and confirm the intended profile. SWARM IT cannot approve access for you. Test the connection by asking for the title of an open test tab.

In standard Chrome and Edge, install the extension from the link above in each required profile. The bundled version updates with the build. For automatic loading, choose a folder path without commas.

## Board

Choose **Open board** to open a maximized window. Select 1, 2, 3, 4 or 6 panels. Three panels stack vertically. Hover over the top-right button in a panel to reveal the address bar and controls over the site. Click to focus the address bar. **Esc** hides the controls. The name and avatar on the left disappear under the pointer so you can reach the site.

Drag the dotted handle in the controls or use Alt and an arrow key on it. Click the name to edit it. **Expand** enlarges a profile and returns it to the board. Grid size and order persist. Open panels keep drafts when you switch pages until you close the board.

**Profiles.** The top-left button or **F9** expands the avatar strip to show names, statuses and separate-window buttons. The board remembers its width. In four- and six-panel grids, blue highlights the current page and white marks the selected profile. Separate windows sit outside that page. Checkboxes persist across launches.

**Activity.** In the full edition, a blue arc on the left avatar means generation, a green check means a reply is ready, a key means sign-in is required and an exclamation mark means a limit or error. Expand or hover to see the status. A short three-note chime signals new replies even on other pages. In **Board hotkeys**, mute it independently of the limit alert. The logo indicator and Windows taskbar icon include other pages too. Without a chat signal the list shows browser state. Clicking a panel enlarges it slightly at its neighbors’ expense.

**Quota resets.** In the full edition the panel title shows the remaining five-hour quota beside the profile name. A dash means no fresh data. Open Usage in ChatGPT and hover over the quota row. Hover over the second period separately. Once the site displays a reset time, hover over the profile in the board list to see local time and the interval remaining. Minute-based estimates are approximate. If a tooltip is missing or cannot be matched to its row, the time stays unknown. The board never opens this menu on its own.

**Atlas.** Click or hover over Atlas or press **F8**. The map starts with no task selected and retains its position on reopening. Use **Try again** on failure or prolonged loading. Return to chats with **Esc**, the Atlas shortcut or a left swipe on the top bar.

**Downloads.** Click the circled down arrow on the top bar for the four latest embedded-panel downloads of this board session, newest first. Drag a file to another chat or click it and paste with **Ctrl+V**. The magnifier reveals it in Explorer. Clearing the list or closing the board removes records only. Files stay on disk. Separate Chromium windows track downloads independently.

**Codex mode.** New full-edition boards start with Codex off. Enable it for the bridge, page selection and queue. Wait for any active operation to finish before disabling it.

**Search.** Press **Ctrl+K** in the board shell and enter part of a name or call sign. Search treats `е` and `ё` as equivalent. Use ↑ and ↓ and press **Enter** to activate a board profile or bring a separate window forward. **Esc** clears the search. Inside a site, its shortcuts remain active.

**Separate window.** Click **↗** beside the name or the two-window icon in the panel header. The live WebView2 page moves without reloading. Sign-in and drafts survive even for panels on another board page. Hover near the bottom of the board and click the mascot to revisit the window. Without a ChatGPT signal it says Browser. Close the window to return the profile to the board.

The board and groups can run together and share WebView2 sessions. Drag an open chat by its header to **Move to group 1** or **Move to group 2** in the top bar. If full, choose a slot to free. The chat stays open.

When opening panels, the board loads compatible enabled Manifest V3 extensions from the regular SWARM IT profile. The puzzle icon lists extensions. Launch Chromium with its own session from that list or the manager.

## Chat bridge · Vodonos v1

The bridge transfers text between **visible board panels**. Each chat has its own session. Normal delivery runs no local model. Each question uses the responding chat’s quota.

1. Open two to six existing ChatGPT conversations with URLs like `https://chatgpt.com/c/…`. In **Chat bridge**, designate any profile as orchestrator. Choose the model inside ChatGPT. Separate windows cannot participate.
2. Choose **Vodonos v1 · Team → Team prompt → Insert prompt**. Add the goal in the orchestrator chat, review and send. The prompt lists available workers’ names and addresses. Refresh it when the team changes.
3. After the reply, choose **Get reply → Check packet** or type the text yourself. An optional GitHub issue or PR link on a separate line goes to every assigned worker. Remove personal data before transfer.
4. Check recipients and text before selecting **Send to team**. Each of up to five workers can receive one task per round. For one recipient use **Assignment** and either insert manually or send and wait.
5. The bridge matches the original question, waits for a new completed reply and groups results by task ID. **Draft summary** returns a successful summary to the orchestrator’s empty editor. **Insert summary** does this manually. Review and send in the chat. You decide whether to start another round.

| Mode | When routing uses a model |
|---|---|
| SWARM IT + Sol on error | Default. Only when Check packet cannot parse the format or addresses. |
| SWARM IT only | Never. Supply a valid packet or manual assignment. |
| Sol routes | On each new analysis requested by button, including free text. |

**Codex connection.** Install [Codex CLI](https://developers.openai.com/codex/cli/). In team mode select **Check Codex**. If signed out, choose **Sign in to Codex** and finish in the system browser. The check reads authorization status and looks for GPT-6.2 Sol with Low effort in the App Server catalog without calling the model. A catalog listing cannot guarantee quota. The check covers shared local Codex authorization. Each web chat has separate access conditions.

Sol receives form text and available worker names and IDs. Screenshots, vault contents and chat history are excluded. Verify suggested addresses before sending. Without the CLI or Sol, select **SWARM IT only** or assign manually.

**Interrupted exchange.** Reopen the original conversations on the same board. **Chat bridge → Collect replies** only reads messages. Check the summary, insert it as a draft and choose **Next round**. If the editor is busy, an error occurs or the question changes, verify what was sent manually. **Close round** removes the local delivery record. Sent messages remain in chats. Never resend a packet without checking.

The board stores one round locally, including IDs, checksums and a GitHub link for role transfers. Task and answer text stay out of the record. After clearing storage or switching PCs, reconcile manually. Bridge tests use local fixtures. Live ChatGPT markup can differ.

### Change orchestrators

Choose the successor and stage under **Chat bridge → Change orchestrator**. Prepare a draft with 20–30% of context remaining and a final record at 15%. Web chat context is not measured automatically. Account quotas measure something else.

- **Existing GitHub file.** Paste `https://github.com/OWNER/REPO/blob/<full SHA>/.swarmit/handoff.json` and click **Check GitHub**. To ask an orchestrator with write access for the link, select **Handoff prompt → Insert in chat**, send and choose **Get link**. Enable **Read with token** for private access.
- **Publish from the board.** Enable **Write JSON to GitHub**. Specify a repository and existing working branch. Paste JSON or request it with **Handoff prompt** and **Get JSON**. Review the text and remove personal data and secrets. Select **Write to GitHub**. Confirm in a separate Windows dialog. After commit, the program rereads the file by SHA. On failure, check the branch on GitHub first.

For private reads or writes, use a [fine-grained GitHub token](https://github.com/settings/personal-access-tokens/new) scoped only to the chosen repository. Reads require **Contents → Read** and writes require **Contents → Read and write**. Enter the token only in the separate Windows dialog. The manager uses it once without saving it or sharing it with chats.

Check the final record and choose **Request acceptance**. The successor needs independent GitHub access. Wait for a summary ending in the exact SHA, review it and click **Confirm change**. After restarting, reopen the same conversations and select **Verify acceptance**. A draft, `BLOCKED` reply or unconfirmed SHA leaves the original orchestrator in charge.

[Technical plan](Docs/BRIDGE.md) · [Handoff format](Docs/handoff.schema.json) · [Project record](.swarmit/handoff.json)

## Codex tasks

Install Codex CLI and verify sign-in under **Chat bridge → Check Codex**. Open **Codex tasks** on the board. Enter up to 64 independent tasks, one per line. Choose 1–8 concurrent runs and click **Start**. Expand a task to read results or retry after failure. The button shows unfinished work even with the queue closed. The manager keeps the queue in memory.

For multiple pages, check the boxes beside Codex in up to six visible panels. Click **To Codex** at the top. Review and edit each excerpt. Each line runs once per page. Two lines on three pages create six of the 64 allowed tasks. Each run receives only its own excerpt. Profile names stay in the local queue for finding results. Navigating clears selection.

Filter by status. Expand a waiting task and choose **Cancel** to remove it. Running processes continue. All tasks use local Codex CLI authorization.

The panel **Codex** button adds up to 3,600 characters of current page text. Remove personal data before sending. Successful submission clears the excerpt from the form. Each task gets its text and excerpt via standard input in a separate read-only `codex exec` process. Each run has five minutes. The list shows the first 2,000 reply characters.

## Proxies and templates

For a new profile or GitHub template, select a saved proxy or enter its address and port. If needed, expand **Add proxy authentication** and enter the credentials. Windows DPAPI protects them. Profiles and copies sharing the address reuse one saved entry. Edit it under **Proxies**. HTTP and HTTPS use Basic. SOCKS5 uses username and password. The manager keeps serving authenticated proxies for active profiles after its window closes.

Open **Templates → Create template** and specify a proxy. The GitHub button in that row opens the template browser. Sign-in persists there. For an old template in **Archive**, choose **Move to GitHub templates**.

Close its window and choose **Create profile** or **Create multiple profiles from template**. Creation and import forms offer the same template through **Choose a template with an account**. For linked profiles, the manager’s GitHub button opens the shared template window with its proxy. You can link existing profiles in settings. Copies inherit the link. Template cookies and vault stay in the template. Regular tabs and WebView2 use independent sign-ins. Enter passwords and second factors only on verified pages.

Tags are optional. Select **Business** for a work account or enter comma-separated tags. Manager search includes tags.

## Sign-in and controls

When the current profile’s vault has an account for the open HTTPS site, the page extension can copy its username and password. On the board, open the upper-right panel controls and click **Sign in**. Choose the account first if several exist. **+** adds a vault entry. Keep the manager open.

If the vault holds the selected account’s 2FA key, the open Sign in panel shows the code and time until refresh. Click to copy. For **Email verification**, check your inbox.

On first launch, select **Add proxy**, then **Create GitHub template**. Save the credentials and open GitHub from the template row. In bundled Chromium or Chrome for Testing, choose **Fill GitHub sign-in**, check the fields and confirm. Regular profiles default to the ChatGPT home page. During upgrade, blank URLs and `https://chatgpt.com/auth/login` change once to `https://chatgpt.com/`. Other home pages remain unchanged.

**⌨** opens hotkey and right-margin settings. **Ctrl+Page Up** and **Ctrl+Page Down** switch board pages by default. Click beside an action and press the desired key or combination. **Esc** cancels recording. Single printable keys work in the shell outside input fields. Windows can intercept system shortcuts. The default upper-right margin is 144 logical pixels.

Bundled Chromium and Chrome for Testing load each profile’s extension at launch. In standard Chrome and Edge, connect it manually through the manager’s limits window and `chrome://extensions` or `edge://extensions`. WebView2 reads the board directly. ChatGPT bars show remaining quota from the visible Usage button or its open menu. A collapsed panel with quota details on the button can stay collapsed. If absent, check sign-in and expand the panel. After restarting the manager or closing the board, saved readings show as last known until that source refreshes them. Codex limits page readings stay separate.

After generation starts, SWARM IT checks the active editor and looks for a new final answer. When Stop and Send controls coexist, one button returning is insufficient. Cancellation, error or missing confirmation can suppress the Ready alert. It signals a new answer. You must check the content and outcome.

## Window sizes

In Auto, one chat opens centered. The fourth goes below the first, preserving three columns. Enable expansion through the group’s **Grid** menu.

- **Height** keeps all three column widths. A collapsed chat or free slot beside an open chat occupies a 32-pixel row. The open panel takes the remaining height.
- **Height and width** lets a tall panel use part of an adjacent column without open chats. Short windows keep their width. A panel can grow to 1.5 times its width at most. Expansion stops when width reaches the chat area height. Click expand for temporary full screen.

Compare both options in the packaged `Preview/SwarmIt-Layout.html`. Start with three chats, then try four and five. In regular Chrome grids, **Arrange windows** gives the last panel in each column the unused height below it.

## Selected board

Choose chat tiles before launch. Saving an empty selection opens nothing. Existing standalone windows remain separate. Add isolated web tabs to the board with a fixed direct or profile proxy route. To change a route, open a copy with a fresh session. Tabs do not inherit account data.

Full builds support up to three concurrent public reads with Node.js 20+ on PATH. Auto uses the profile proxy first and allows direct fallback only for transport failures before a response. Interactive tabs stay on the proxy. Sign-in, challenges, denials and rate limits require owner action. Resume one read at a time. The optional Windows registration journal records owner actions for one HTTPS origin with a dedicated DPAPI-protected address. No live mailbox adapter is enabled.

Run python QA/window_smoke.py --selected on Windows for the private desktop route and restart check.

## Development

Use [Task Handoff](.agents/skills/task-handoff/SKILL.md) to continue one task.

**Desktop only.** Exclude mobile versions, phone layouts and mobile tests. Target a 2560 × 1440 display, keyboard and mouse. Preserve the grid, compact headers and Chrome sidebar across window sizes and Windows scaling.

- [User guide](SwarmItBrowser/README.txt) covers the extension, hotkeys, groups and data storage.
- [Tests and demo builds](QA/README.md) use no working accounts. UI tests need Node.js and Playwright.
- [Independent review brief](Docs/CRITIC.md) covers chats, Atlas and GitHub. It includes two views of three chats at 2560 × 1440.
- [Version 2.1 review](Docs/REVIEW.md) describes limitations, development and manual Windows checks.
- [Windows sources](SwarmItBrowser/Windows) include [Microsoft.Web.WebView2 1.0.4402.50](https://www.nuget.org/packages/Microsoft.Web.WebView2/1.0.4402.50), its [license](SwarmItBrowser/Windows/LICENSE-WebView2.txt) and [notices](SwarmItBrowser/Windows/NOTICE-WebView2.txt). Rebuild manually with `Windows\Build.cmd`.

![Profile manager with test data](Preview/Manager.png)
