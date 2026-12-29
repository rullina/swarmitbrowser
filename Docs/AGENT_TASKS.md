# Task instructions

[Standing rules](../AGENTS.md)

## Delivery

For requested file transfers bundle the files, including any requested reports, measurements or patches, in one ZIP. Upload to GitHub Releases in `rullina/assets`, verify the download and share the link and SHA-256. If upload fails, give the ZIP, hash and reason in chat. An answer, PR or continuation alone needs no archive.

## Skills

- Bug, regression or unexpected failure — reproduce, isolate the cause, fix within scope, replay and check nearby cases. Use `systematic-debugging` for unresolved causes. Reuse a specialist's evidence for the same revision and conditions. If stuck, change the hypothesis or report the missing evidence.
- Failed GitHub Actions check — inspect that head's failing job with `gh-fix-ci` or the integration. Share only relevant sanitized evidence. Fix within the authorized scope. Ask for any missing authority. For external CI give the details URL. Pending or missing checks leave CI unverified.
- Repeatable browser workflow — reuse existing tests or use `playwright` in an isolated desktop profile. Keep credentials, sessions and personal data private.
- Use [task-handoff](../.agents/skills/task-handoff/SKILL.md) for a continuation. Avoid duplicate briefs.

For product handoff changes use the [schema](handoff.schema.json) and matching tests. A continuation prompt cannot authorize a relay, a live account test or a send.
