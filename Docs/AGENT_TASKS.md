# Task instructions

[Standing rules](../AGENTS.md)

## Delivery

For requested file transfers bundle the files, including any requested reports, measurements or patches, in one ZIP. Upload to GitHub Releases in `rullina/assets`, verify the download and share the link and SHA-256. If upload fails, give the ZIP, hash and reason in chat. An answer, PR or continuation alone needs no archive.

## Skills

- For unexplained failures reuse current evidence. Isolate the cause, fix within scope and replay the failure and a nearby case. `systematic-debugging` is optional for unresolved cases.
- Failed GitHub Actions check — inspect that head's failing job with `gh-fix-ci` or the integration. Share only relevant sanitized evidence. Fix within the authorized scope. Ask for any missing authority. For external CI give the details URL. Pending or missing checks leave CI unverified.
- Repeatable browser workflow — reuse existing tests or use `playwright` in an isolated desktop profile. Keep credentials, sessions and personal data private.

For product handoff changes use the [schema](handoff.schema.json) and matching tests. A continuation prompt cannot authorize a relay, a live account test or a send.
