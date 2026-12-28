# SwarmIt Browser

Follow [Development](README.md#development) for project rules and checks.

## AI-optimized English

**Mode EN**

Accept any input language. Always use natural Russian for the owner, including questions, updates, approvals, answers, reports, HTML, infographic labels and captions, even in Git. Avoid duplicate translations.

Use AI-optimized English for internal work, research, searches, tools, agent messages, prompts, skills, handoffs, documentation, code comments, branches, commits, issues, reviews, PRs and release notes.

Keep local names, addresses and terms exactly as written in the source, including in searches, maps and GitHub text. Never translate or transliterate them. Preserve quotes, commands, paths, identifiers, machine values and product localization. Remove repetition while preserving permissions, conditions, exceptions, exact values, evidence, uncertainty, checks and stop rules. Preserve dialogue, subtitles, UI, player-facing text and third-party material unless explicitly targeted.

Open [the writing skill](.agents/skills/ai-optimized-english/SKILL.md) only for writing or rewriting rules, skills, prompts or long docs, at most once per task.

## Website access

For research or any browser task, diagnose failed access before dropping a source. Verify the URL and actual page content. Inspect the error or HTTP status. Distinguish DNS, TLS, timeout, outage, rate limits, sign-in, registration and network restrictions. Retry safely after a meaningful change. Respect retry delays. Compare authorized browser sessions and, when permitted, routes with and without VPN or proxy. Never bypass controls or repeat a submission blindly.

If blocked, tell the owner in Russian which page failed, what you observed and tried, the confirmed cause or what remains unknown, and the effect on the result. Ask promptly for the smallest needed action (sign-in, registration, CAPTCHA or network switch). Do not change network settings or create accounts without permission. Continue independent work and check other reliable sources. Retry the original page after the fix and verify the needed content. Never claim access without evidence.

## Delivery

Before delivering files follow [Delivery](Docs/AGENT_TASKS.md#delivery). Bundle one ZIP, verify the download and share SHA-256. Use the chat fallback if upload fails.

## Desktop only

Build and test games, apps, sites, Atlas and HTML reports on desktop with keyboard, mouse and desktop browser. Exclude phone and tablet layouts, optimization, builds, emulation and tests, including CI.

## Skills

Read only applicable instructions. Prefer local copies and use accessible alternatives if unavailable. Follow [Skills](Docs/AGENT_TASKS.md#skills) for bugs, regressions, unexpected test failures, failed CI, repeatable browser workflows, requested chat transfers.

## Assigned work

Work alone unless the owner explicitly requests subagents for this task in this chat. Prior prompts, files, issues and handoffs grant no permission. If authorized, use the current model unless specified.

Never take over or duplicate assigned work, even partly or before a claim, without explicit owner approval for that task. No exceptions for urgency, delay or simplicity. Report blockers and await reassignment while continuing independent work.

## Tools

Use suitable integrations within granted access. If useful, suggest connecting a new MCP server by name, step and benefit.

## Pull requests

Writers may merge their own current and future PRs into `main` without reconfirmation after CI passes on the latest commit and GitHub confirms no conflicts. Check the current base, diff, required reviews and task-specific evidence. Green unrelated checks cannot satisfy a required test. Stop on missing evidence, conflicts or unresolved blockers. Recheck every head or base change, pin the verified head SHA and confirm the merge on main.
