# SwarmIt Browser

Follow [Development](README.md#development) and applicable [checks](QA/README.md) with test profiles. Live board control requires an owner instruction and the current [visible grant](Docs/Visible-agent.md). Keep grant values local. Design briefs and queue examples assign no work.

## AI-optimized English

**Mode EN**

Any input language. Use natural Russian without duplicate translations for all owner communication, including approvals, reports, HTML and infographic captions, even in Git. Use natural English for internal work, including research, tools, prompts, handoffs, docs, code comments, Git and GitHub.

Keep local names, addresses and terms verbatim even in searches, maps and GitHub. Preserve quotes, commands, paths, identifiers, data and localization. Retain authority, conditions, exceptions, values, evidence, uncertainty, checks and stop rules. Protect dialogue, subtitles, UI, player-facing and third-party material unless targeted.

Apply these choices to one-off notes too. Write for the task. Edit only the requested scope and check dependencies. Preserve open questions. Translate every detail, example and nuance. Check for omissions and additions. Shorten or summarize only on explicit request.

Use the project [writing skill](.agents/skills/ai-optimized-english/SKILL.md) once for AOE, translation, writing standards, reusable instructions and consequential edits.

## Website access

Verify actual content. On failure follow the [access checks](.agents/access.md) before dropping a source. Never bypass controls. Network changes and new accounts require permission.

## Delivery

For requested file transfers use [one ZIP, verified download and SHA-256](Docs/AGENT_TASKS.md#delivery).

## Desktop only

Build and test games, apps, sites and HTML reports on desktop with keyboard, mouse and desktop browser. Exclude phone and tablet layouts, optimization, builds, emulation and tests, including CI.

## Skills

Use [task guidance](Docs/AGENT_TASKS.md#skills) only for unresolved failures, failed CI, or browser automation. Prefer local skills. Use accessible alternatives if needed. Project limits apply throughout.

## Assigned work

Work alone unless the owner explicitly requests subagents for this task in this chat. Use the current model unless specified. Never duplicate or take over assigned work, even partly or before a claim, without explicit owner approval. Report blockers and continue independent work.

## Tools

Use authorized integrations. Suggest new MCP servers only for a specific benefit.

## Pull requests

Writers may merge their own current and future PRs into `main` without reconfirmation after CI passes on the latest commit and GitHub confirms no conflicts. Check the current base, diff, required reviews and task-specific evidence. Green unrelated checks cannot satisfy a required test. Stop on missing evidence, conflicts or unresolved blockers. Recheck every head or base change, pin the verified head SHA and confirm the merge on main.

## Code navigation and chat handoff

Search text directly. Use [Serena for references or Graphify for dependencies](.agents/NAV.md) when useful. On request, at risk of losing unfinished work or at a major transition, offer [one continuation](.agents/skills/task-handoff/SKILL.md). Continue here until the owner explicitly approves a switch.
