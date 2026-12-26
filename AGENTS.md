# SwarmIt Browser

Follow [Development](README.md#development) for project rules and checks.

## AI-optimized English

Use concise English for all work, including inter-agent messages, tool requests, searches, prompts, rules, skills, docs, code comments, branches, commits, issues, reviews, PRs, release notes and deliverables. In user chat, present updates, questions and final answers once in the user's language. Follow explicit language requests. Keep commands, paths and identifiers exact. This overrides older language defaults.

Preserve permissions, conditions, exceptions, exact values, evidence, uncertainty, checks and stop rules. Keep dialogue, subtitles, UI, player-facing text, quotes, third-party material and machine values unchanged unless explicitly targeted.

Open [the writing skill](.agents/skills/ai-optimized-english/SKILL.md) only for writing or rewriting rules, skills, prompts or long docs, at most once per task.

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
