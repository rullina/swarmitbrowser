# Task instructions

[Standing rules](../AGENTS.md)

## Delivery

Bundle each delivery in one ZIP, even a single file. Include reports, measurements, and patches. Upload to GitHub Releases in `rullina/assets`, verify download, and share one link with its SHA-256. For teams record both in the agreed journal, issue, or release notes accessible to the lead. If upload is unavailable, attach the ZIP in chat with hash and reason for manual transfer.

## Skills

- Bug, regression or unexpected failure — reproduce, isolate the cause, fix within scope, replay and check nearby cases. Use `systematic-debugging` for unresolved causes. Reuse a specialist's evidence for the same revision and conditions. If stuck, change the hypothesis or report the missing evidence.
- Failed GitHub Actions check — inspect that head's failing job with `gh-fix-ci` or the integration. Share only relevant sanitized evidence. Plan and apply only explicitly approved fixes. For external CI give the details URL. Pending or missing checks leave CI unverified.
- Repeatable browser workflow — reuse existing tests or use `playwright` in an isolated desktop profile. Keep credentials, sessions and personal data private.
- One unfinished task moving to a new chat on request — use [task-handoff](../.agents/skills/task-handoff/SKILL.md) once. Skip summaries, parallel assignments and duplicate templates.

For product handoff changes use the [schema](handoff.schema.json) and matching tests. A continuation prompt cannot authorize a relay, a live account test or a send.
