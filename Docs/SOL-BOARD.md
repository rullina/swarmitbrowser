# Sol · SWARM IT board fixes

Queue these tasks after the main board review. This PR only specifies them. Start a new branch from the accepted version. Verify each change separately. Tasks 1–3 cover downloads.

### Scope

- Desktop Full and Multi boards only. Preserve Groups, the manager, window layout, page membership, limit cache and Windows messages.
- Keep the existing collapsible sidebar, current-page highlighting, statuses, reply counts, reset times and Atlas reload. Use one list and one status source.
- Main files are `SwarmItBrowser/desk/board.html`, `board.js` and `board.css`. Check `QA/board_checks.cjs`, `QA/board_sidebar_checks.cjs` and `QA/profile_search_checks.cjs`.

## Priority 1 · Selection and focus

### 1. Keep selection when a download arrives

`showDownloads` in `SwarmItBrowser/desk/board.js` resets focus to the panel. Ctrl+C can then copy the wrong file after keyboard selection.

- Track file ID and action (file or magnifier) across row moves. Names can match.
- If the file leaves the latest four, focus the panel and suppress Ctrl+C until reselection. On normal opening, Ctrl+C still copies the newest file.
- Keep focus on **Clear list** (“Очистить список”) while visible. When empty, Esc closes the panel and focuses the downloads button. Updates to a closed panel must never steal focus.

### 2. Fix keyboard navigation

From the panel, ↑ selects the last file and ↓ the first. From a magnifier, navigate relative to its file. Stop at list boundaries. On empty lists, avoid errors and host commands.

## Priority 2 · Labels and feedback

### 3. Announce new downloads to screen readers

Keep the accessible name and tooltip in sync with the dot. Restore **Downloads** (“Загрузки”) on open or clear. Keep filenames out of window titles.

### 4. Distinguish the window actions

Keep the arrow on sidebar `.separate` with **Open a separate browser** (“Открыть отдельный браузер”). Use overlapping windows on `[data-action=detach]` with **Detach the current chat pane** (“Вынести панель с текущим чатом”). Check tooltips and accessible names on narrow cards. Preserve `external` and `detach`.

### 5. Count search matches

For nonempty queries show the actual ratio, e.g. “1 of 6” (“1 из 6”), without wrapping or resizing. Restore the original label on clear. Test call signs, “е” and “ё”, arrow navigation across sections and live status changes during search.

### 6. Hide missing Multi metrics

Multi has no limit source. Show only name and window state on avatar hover. In Full show known periods only, including zero. If both are missing, show one manager explanation. Use separate fixtures per build.

### 7. Explain missing reset times

In Full, when a percentage lacks a time, show “Hover over the limit in ChatGPT’s Usage menu” («Наведите на лимит в меню “Использование” ChatGPT») once across both periods. Remove it when both dates arrive. Change only `showAgentDetails` presentation. Preserve parsing and manual menu access.

### 8. Keep shortcut labels current

In `syncKeys` update `#boardKeys`, `#closeAtlas` and search tooltips after remapping. Show Esc and any secondary Atlas close key. Advertise only assigned settings shortcuts. Test F7 instead of F8, clearing and resetting.

### 9. Expose long names in narrow panels

Test 64 characters, identical prefixes, “Done ×12” (“Готово ×12”) and a checked box. Expose truncated `.agent-name` and `.panel-state` values on focus and hover. Avoid overlapping tooltips and shifts in the six-chat grid.

## Acceptance

Use test profiles without accounts. Give each item an action and expected result. Attach 1280 × 720 and 2560 × 1440 screenshots for visual changes. Test F9, Ctrl+K, Esc and keyboard navigation with the sidebar open and collapsed. Keep four downloads, dragging and opening in Explorer. Add no dependencies.

Install Chromium, set `SWARMIT_TEST_BROWSER` and run from the project root.

```sh
npm ci --prefix QA --ignore-scripts
python QA/browser_checks.py
node QA/board_checks.cjs
node QA/board_checks.cjs --browser-only
```

Report completed numbers, files and results. List checks requiring real Windows separately.
