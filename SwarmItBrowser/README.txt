SWARM IT on Windows 10/11 x64

Extract the entire archive to its own local folder. Before upgrading, close all windows and back up your data. When upgrading from a portable version, copy the old profiles folder beside the new EXE before first launch. If absent, the manager checks %LOCALAPPDATA%\PolkaProfiles. The existing permanent store takes priority.

Full     %LOCALAPPDATA%\SwarmItBrowser\profiles
Multi    %LOCALAPPDATA%\SwarmItMulti\profiles

Close all windows before running Backup.cmd or Restore.cmd. Backup.cmd saves a complete copy in the adjacent Backups folder. Restore.cmd restores the latest copy under the same Windows account and keeps the previous state in before-restore-…. Protect your backups.

1. Start.cmd — profile manager

Source runs require Python 3.10+ and Chrome, Edge, Chromium or Chrome for Testing. No pip packages are required. You can also run py -3 polka.py in this folder.

Add your proxy, create one profile, set https://chatgpt.com/ and check sign-in. For blank profiles, open Import, choose characters without logins, select 15 or 16 and specify at least one proxy. All 16 portraits remain available in the editor with fewer profiles. To try the interface locally without accounts, open the HTML demos in Preview. For source runs, build them first as described in QA/README.md.

Board

Select Open board and choose 1, 2, 3, 4 or 6 panels. The board and groups share WebView2 sessions and require .NET Framework 4.8 and Evergreen WebView2 Runtime x64.

- F9 reveals names and statuses on the left. Light blue marks the current page and white marks the active profile. Ctrl+K opens search, F8 opens Atlas and Esc returns to the board.
- Drag the dots or focus the handle and press Alt+Arrow. Click a profile name to rename it.
- Click ↗ beside the name or the two-window button on the panel to move the live page to a separate window. Sign-in and drafts survive the move. Close the window to return the page to the board. Mascots and separate window statuses appear at the bottom.

Sign-in controls sit below each panel’s address bar. Click + to save credentials for the current HTTPS site. For Email verification, check your inbox. For Authenticator app, select the vault entry with the key and click its rotating 2FA code.

The board reads remaining ChatGPT quota from the visible Usage button or the open menu. Hover over the relevant row in ChatGPT’s Usage menu, wait for its tooltip, then hover over the avatar on the left to see the reset time. Board sign-in and usage readings require no extension.

In Full, a blue arc on the left avatar means the chat is generating a reply. A green check means the reply is ready. A brief three-note chime announces a new answer even on another board page. Click the keyboard icon to mute it in Board hotkeys.

During generation, less than 25% remaining in the five-hour window triggers a separate alert and a handoff tip. An amber ring marks the profile. Go to task opens its panel, More cycles through alerts and × hides the tip until the next request. The alert sends nothing to chat. Mute it independently in the same menu.

Chat bridge and Codex

Choose the orchestrator from visible open chatgpt.com/c/… conversations in Chat bridge. Use Assignment for one recipient. For a team, paste the prompt into the orchestrator chat, add the goal, send it and wait for a reply.

Select Get reply, then Check packet. On a format error, hybrid mode sends the text and worker addresses to Sol through the signed-in Codex CLI. Select SWARM IT only to disable model assistance. Verify recipients before clicking Send to team. To return results to the orchestrator chat, select Draft summary before dispatch. Send the summary yourself.

In Change orchestrator, manually choose a preliminary or final handoff. To transfer the role, use a GitHub link containing the full commit SHA for the final .swarmit/handoff.json. Compare the file with the successor’s reply before confirming the change.

For Codex tasks, install Codex CLI and run codex login. Check Codex on one or more board panels. Click Send to Codex, review the excerpts and remove private data. Enter one task per line. Clicking Run sends each line separately for each selected page. Under Codex tasks, filter results by status, cancel pending tasks or retry failures.

Separate windows

Chat windows normally show tabs and the extension toolbar. Compact mode hides tabs and the address bar. Chrome may still show a system title, origin and warnings. Change Compact chat windows under Settings and Help for the next launch. Extension installation, third-party sign-in and the side panel may require a normal window. Set the side panel position to the right in Chrome.

Press G outside input fields to open window grids. Select profiles launched by the manager, open Windows, assign roles and screens, save and apply. Drag cards or use Alt+Arrow on a handle. Arrange windows works on open profiles. If Windows blocks moves between desktops, use Win+Tab. Ctrl+Win+←/→ switches desktops.

Manifest V3 extensions

Windows builds include ChatGPT by OpenAI. On the board, click the puzzle icon on a profile panel and confirm opening a separate browser session. In Chromium, select Extensions → ChatGPT or press Ctrl+Shift+Period and confirm the connection. Disable automatic loading under Settings and Help. For source runs, prepare the extension from the repository root with python QA/chatgpt_extension.py.

The manager loads the SWARM IT extension when starting a separate profile in bundled Chromium or Chrome for Testing. It reads remaining quota from the ChatGPT sidebar in separate windows. Codex page limits are tracked separately.

In standard Chrome, open Limits, prepare the extension and copy the path for that profile. Open chrome://extensions in the same profile, enable Developer mode and load that folder unpacked. In Edge, use edge://extensions. Each profile has its own path. Never load the program’s shared extension folder. After an update, remove the old version in the browser or reload the prepared extension. Verify the connection confirmation. To stop using it, disable the link and remove the extension from the browser.

2. Start-Groups.cmd — experimental groups

Create at least one profile, then open Start-Groups.cmd or select Groups in the manager. Run Start-Groups.cmd directly for two windows without an extra manager window. Install .NET Framework 4.8 and Evergreen WebView2 Runtime x64. See https://developer.microsoft.com/microsoft-edge/webview2/

If the EXE is missing or its sources have changed since the last build, Windows\Build.cmd builds the unsigned Windows\SwarmDesk.exe. The folder must be writable. Microsoft.Web.WebView2 1.0.4402.50 components are included. Install the runtime separately.

Test one profile first. WebView2 and Chrome use separate data folders. Sites may restrict sign-in. Never copy Cookies or Local State into these folders. If sign-in fails, use Start.cmd. Groups do not create virtual desktops automatically. Press Win+Ctrl+D to create one, then use Win+Tab to drag the second window there.

Choose a character or ＋ Chat. On first use, set the role, Atlas node if available and service. Click Open chat. Each group has six slots. Clipboard button 1 copies “Your name is {имя}.” with the chat’s call sign. Paste with Ctrl+V. The model learns the name only when you send it.

Under Group → Copy buttons, edit the text or add up to three buttons. Both windows share group settings. Chrome side panel buttons are configured per profile. Keep secrets out of templates, roles and notes.

- With focus in the local shell, use 1–6 for slots, A for Atlas and Esc to leave the expanded view. Sites receive their own keystrokes. To return focus to the shell, click Back to chats or the frame.
- Collapse a chat with the minus button and click its row to expand it. Its slot and key remain assigned. Click the expanded chat’s name to free its slot.
- Header arrows move chats between groups. Drag one header onto another to swap panels, or press Alt+←/→ on a name.
- The group menu can open settings in visible ChatGPT panels and return to chats. These commands never change account settings or send messages.

Auto centers a single panel and places the fourth below the first. In Grid, select 3 × 2 · Height only for fixed column widths. An empty cell above or below an open chat shrinks to 32 px. The 3 × 2 · Height and width option also gives a lone tall chat part of a free adjacent column. Each group keeps its own choice. Compare layouts in Preview\SwarmIt-Layout.html in a ready-made build.

When both groups are active, check the selected slot. If it changes while you fill in Who am I?, choose a free slot or confirm replacement of the specific chat. The form keeps your role.

3. Data storage

The profiles folder sits beside the program for source runs. It contains profiles.sqlite3, profiles, panel, usage-addon and groups. WebView2 site data lives in profiles\groups\views. Restart both groups to pick up character and proxy changes. Slots and roles persist, but the same URL and site drafts may be lost. Save important text before exiting. Sign out of the WebView2 site separately before deleting a profile. Manager deletion leaves profiles\groups\views intact.

Windows DPAPI protects vault passwords and TOTP keys. Restoring a .swarm file requires the same profile with the same internal ID, an empty vault and the original Windows user’s DPAPI environment. Exporting names and proxies to JSON cannot restore the vault. Deleting the profile prevents normal recovery. Windows may retain and sync clipboard history.

Profile copies include settings and optionally bookmarks. Active sessions and passwords stay behind. For shared GitHub sign-in, use the manager’s GitHub button for profiles linked to the template. Links in separate tabs use their own session.

Checks from the SwarmItBrowser folder

py -3 -m unittest discover -v
node test_ui.cjs
node test_extension.cjs
node test_percent.cjs
node test_desk.cjs

Only the JavaScript tests require Node.js 20+. The application runs without it.
