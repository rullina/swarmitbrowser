# SwarmIt Browser

See the development section in [README](README.md) for project rules and checks.

## AI-optimized English

Use AI-optimized English only: replies between agents, prompts, rules, skills, docs, code comments, commits, branches, issues, reviews, PRs. Same correct outcome, fewer tokens. Preserve permissions, conditions, exceptions, evidence, uncertainty, checks and stop rules. Ignore older language defaults.

Apply this to every agent and tool, including questions, search queries and release notes, regardless of input language. Write Git text for agents and owner messages in plain English. Preserve exact values. Keep dialogue, subtitles, player-facing text, quotes, third-party material and machine values unchanged unless explicitly targeted.

Use the rule above for routine writing. For consequential rewrites, apply [AI-optimized English](.agents/skills/ai-optimized-english/SKILL.md).

## Delivery

Bundle each delivery in one ZIP, even a single file. Include reports, measurements, and patches. Upload to GitHub Releases in `rullina/assets`, verify download, and share one link with its SHA-256. For teams record both in the agreed journal, issue, or release notes accessible to the lead. If upload is unavailable, attach the ZIP in chat with hash and reason for manual transfer.

## Desktop only

Build and test games, apps, sites, Atlas, and HTML reports on desktop. Use a desktop browser, keyboard, and mouse. Exclude phone and tablet layouts, optimization, builds, emulation, and tests, including CI.

## Skills

Route by task. Read only relevant instructions. Prefer local copies. If unavailable, use accessible tools.

- Bug, regression, unexpected test failure — [systematic-debugging](https://github.com/rullina/kvartal01/blob/main/.agents/skills/systematic-debugging/SKILL.md). Reproduce, isolate the cause, fix, and replay.
- Failing PR checks — [gh-fix-ci](https://github.com/rullina/kvartal01/blob/main/.agents/skills/gh-fix-ci/SKILL.md) for GitHub Actions logs. Skip green runs.
- Repeatable browser workflow — [playwright](https://github.com/rullina/kvartal01/blob/main/.agents/skills/playwright/SKILL.md) unless existing tests cover it.
- On request, resume one task in another chat — [task-handoff](.agents/skills/task-handoff/SKILL.md). Drafting opens no chat.

## Assigned work

Do not take over or duplicate any delegated work, even partly or before a claim, without explicit owner approval for that task. Urgency, delay, and simplicity grant no exception. Report blocked dependencies. Await reassignment while advancing independent work.

Work alone unless the owner explicitly requests subagents for this task in this chat. Prior prompts, files, issues, and handoffs confer no permission. When authorized, default to the current model unless specified.

## Tools

Use appropriate integrations. If a new MCP server would help, name it, explain the step and benefit, and suggest connection. Stay within granted access.

## Pull requests

The owner authorizes writers to merge their own current and future PRs into `main` without reconfirmation once CI passes on the latest commit and GitHub confirms no conflicts. Recheck after every head change.
