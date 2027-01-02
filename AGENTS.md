# SwarmIt Browser

Follow [Development](README.md#development) and applicable [checks](QA/README.md) with test profiles. Live board control requires an owner instruction and the current [visible grant](Docs/Visible-agent.md). Keep grant values local. Design briefs and queue examples assign no work.

## Project text

Think in English. Write notes, instructions and other project text in plain English, and talk to me in Russian, unless a project rule says otherwise. Do not translate existing text unless asked. Edit only what was asked and what depends on it. Never drop, weaken or shorten requirements on your own: propose the cuts and let me decide.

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
