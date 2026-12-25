# SwarmIt Multi for Windows 10/11 x64

1. Extract all of **SwarmIt-Multi-Windows-x64** into a separate writable folder. Never mix files from the two builds.
2. Double-click **SwarmItMulti.exe**. Python and Chromium are included.
3. Select **Add proxy**, save the address and select **Create GitHub template**. Open GitHub from the template row. In bundled Chromium choose **Fill GitHub sign-in** and confirm on the site. Create a profile from the template. Profiles open the ChatGPT home page by default.
4. Select **Open board**. Choose 1, 2, 3, 4 or 6 panels. Type a URL and press Enter. The board requires .NET Framework 4.8 and [WebView2 Runtime x64](https://developer.microsoft.com/microsoft-edge/webview2/).

**F9** shows names and controls in the left profile panel. Blue groups profiles on the current page. White marks the selected profile. **Ctrl+K** searches profiles. **Ctrl+L** focuses the active panel’s address bar. Drag the dotted handle or use Alt and an arrow key on it. The expand button returns you to the board without reloading.

Select **↗** beside a name or the two-window icon to move the current WebView2 page to a separate window. Sign-in and drafts survive without reloading. Close the window to return the page. Multi supports extension installation, the vault and standalone window layouts.

Data lives in `%LOCALAPPDATA%\SwarmItMulti\profiles`. Close both editions and make a separate backup before switching. Before the first launch, copy the old `profiles` folder beside the new EXE. If absent, the manager checks PolkaProfiles. An existing permanent store takes priority. Run one edition at a time because both use the same local extension port and board lock.

Close the manager and all windows. Use **Backup.cmd** for a local copy and **Restore.cmd** to restore the latest backup under the same Windows user. The previous state stays in `before-restore-…`. Copies in `Backups` contain confidential data. Never share them.

On a GitHub or ChatGPT sign-in page, choose the account below the address bar. If its key is in the vault, the 2FA button shows the code and time until refresh. Click to copy.

Click **Atlas** or press **F8**. Choose **Try again** if loading fails. Use the drawer to work with Kvartal 01 Atlas Live and copy text. **Esc** closes it. Use **⌨** to change shortcuts for Atlas, the profile list and board pages.

## Control tabs with ChatGPT

Both Windows builds include [ChatGPT by OpenAI](https://chromewebstore.google.com/detail/chatgpt/hehggadaopoacecdllhhajmbjkdcmajg). The manager loads it when a profile starts in a separate Chromium or Chrome for Testing window. It has broad access to pages, tabs and history. To disable automatic loading across profiles, open **Settings and Help** before launching a window. Manage existing store installations in the browser.

1. Click the puzzle icon on a board panel and confirm the browser launch for extensions. The WebView2 session stays on the board. Chromium may require a separate sign-in.
2. In the profile window, use **Extensions → ChatGPT** or **Ctrl+Shift+Period**. If compact mode is on, disable it in manager settings and restart the profile.
3. Follow OpenAI’s prompts and confirm the intended profile. SWARM IT cannot approve access for you. Test the connection by asking for the title of an open test tab.

In standard Chrome and Edge, install the extension from the link above in each required profile. The bundled version updates with the build. For automatic loading, choose a folder path without commas.
