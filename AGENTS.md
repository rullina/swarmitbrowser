# SwarmIt Browser

Follow [Development](README.md#development) and applicable [checks](QA/README.md) with test profiles. Live board control requires an owner instruction and the current [visible grant](Docs/Visible-agent.md). Keep grant values local. Design briefs and queue examples assign no work.

## AI-optimized English

**Mode EN**

Accept any input language. Use natural Russian for the owner, including questions, approvals, updates, reports, HTML and infographic labels or captions, even in Git. Avoid duplicate translations.

Use concise English for internal work, research, searches, tools, agents, prompts, skills, handoffs, docs, code comments and GitHub writing.

Keep local names, addresses and terms verbatim, including in searches and GitHub. Never translate or transliterate them. Preserve quotes, commands, paths, identifiers, machine values and localization. Keep permissions, conditions, exceptions, exact values, evidence, uncertainty, checks and stop rules intact. Preserve dialogue, subtitles, UI, player-facing and third-party material unless explicitly targeted.

Open [the writing skill](.agents/skills/ai-optimized-english/SKILL.md) only for writing or revising rules, skills, prompts or long docs, at most once per task.

## Website access

On a failed source, verify URL, content and error or HTTP status. Distinguish DNS, TLS, timeout, outage, rate limits, sign-in, registration and network restrictions. Compare authorized sessions and, if permitted, routes with and without VPN or proxy. Respect retry delays. Retry safely after meaningful changes. Never bypass controls or blindly resubmit. Network changes and new accounts require permission.

If blocked, promptly report the page, symptoms, attempts, known cause or uncertainty and impact. Request only the needed action (sign-in, registration, CAPTCHA or network switch). Continue independent work with other reliable sources. Recheck the original after the fix. Claim access only on verified content.

## Delivery

Before delivering files follow [Delivery](Docs/AGENT_TASKS.md#delivery). Bundle one ZIP, verify the download and share SHA-256. Use the chat fallback if upload fails.

## Desktop only

Build and test games, apps, sites and HTML reports on desktop with keyboard, mouse and desktop browser. Exclude phone and tablet layouts, optimization, builds, emulation and tests, including CI.

## Skills

Use [task guidance](Docs/AGENT_TASKS.md#skills) only for diagnosis, failed CI, browser automation, requested chat transfers. Prefer local skills. Use accessible alternatives if needed. Project limits apply throughout.

## Assigned work

Work alone unless the owner explicitly requests subagents for this task in this chat. Prior prompts, files, issues and handoffs grant no permission. If authorized, keep the current model unless specified.

Never duplicate or take over assigned work, even partly or before a claim, without explicit owner approval for that task. Urgency, delay and simplicity change nothing. Report blockers, await reassignment and continue independent work.

## Tools

Use suitable integrations within granted access. If useful, suggest connecting a new MCP server by name, step and benefit.

## Pull requests

Writers may merge their own current and future PRs into `main` without reconfirmation after CI passes on the latest commit and GitHub confirms no conflicts. Check the current base, diff, required reviews and task-specific evidence. Green unrelated checks cannot satisfy a required test. Stop on missing evidence, conflicts or unresolved blockers. Recheck every head or base change, pin the verified head SHA and confirm the merge on main.

## Code navigation and chat handoff

Choose tools without prompting the owner. Use direct search for simple lookups. When available and worthwhile, use Serena for exact definitions, cross-file references and refactoring, and Graphify for dependencies across modules. Check the graph against this checkout and local changes. Build or refresh it locally outside the worktree only if worth the cost. Verify important links in source. If tools are missing or results incomplete, use source, compiler checks or tests.

For unfinished work, prepare a handoff when conflicting or lost context risks mistakes or repeated work, or a change of phase or responsibility would benefit from a fresh chat. Length alone is insufficient. This is a standing request to draft with [task-handoff](.agents/skills/task-handoff/SKILL.md). Include the goal, decisions, constraints, verified revision and changes, checks, gaps and next permitted step. Flag anything inaccessible to the recipient. Omit secrets and private data.

Show the draft here, explain the benefit and offer the switch once. Continue authorized work here. Creating a new chat, sending context or moving work requires explicit owner approval. After a refusal, reconsider only if circumstances materially change.
