# SWARM IT · GitHub, orchestration and chat relay

Design for [PR #11](https://github.com/rullina/swarmitbrowser/pull/11) from `b28616f`. See README for shipped features. At baseline the manager runs independent jobs via `codex exec --ephemeral`, keeps its queue in memory and does not manage persistent chats.

**GitHub holds the project and confirmed work state.** The orchestrator decides, cloud workers develop, and local Codex with SWARM IT relays assignments, results and readings. Recovery on another PC should need only the main issue or PR link.

## First cross-browser route

Each panel has an isolated WebView2. The trusted board shell knows profile IDs, current conversation URLs and navigation numbers. Only the host accesses selected pages. Pages cannot command the manager.

1. The user assigns orchestrator and worker to different ChatGPT panels. Bind roles to profile IDs across renames. Cancel a stale route on navigation. Start with two existing conversations.
2. Read the orchestrator’s last complete reply into an editable field or enter a task manually with an optional GitHub issue or PR link. Never collect full history or invoke Codex to read.
3. Verify task and recipient. Paste only into an empty worker editor. Default to manual send. Explicit opt-in may send one task and return one reply. Never retry blindly.
4. Poll only the active participant at short intervals. Match the new user message by text and turn ID. Relay only status during generation. Retrieve the stable new answer once after completion.
5. Return the reply to the original conversation for review. It cannot authorize rerouting, other work or GitHub actions. Stop after one exchange. The orchestrator decides acceptance and the next question.
6. Stop and explain URL changes, missing profiles, unsupported markup, occupied editors, timeouts and length limits. Preserve sign-in protections. Never read password fields or log chat contents.

**Prototype test.** Use two isolated WebView2 instances with local fixtures. Test round trip, generation wait, stale replies, navigation, draft preservation and duplicate-send prevention. Validate changing live markup in test chats before autonomous use. External browsers need a separate connection.

## 1. User workflow

In the proposed **Team** screen select a GitHub repository and main issue or PR, any profile as orchestrator, an available Astra model, workers and a shared goal. Press **Start**. Windows installation and normal use should require no commands. Show each role’s service and account at first connection.

Display name, model, task, state, free chat context and remaining account quota separately. Mark estimates ≈ and missing readings “No data”. Offer “Pause”, “Hand off now”, “Open log” and “Resume”. Preserve role, board position and call sign across chat changes.

## 2. Responsibilities

| Participant | Duties |
|---|---|
| Selected orchestrator, e.g. GPT-6.3 Astra | Split goals into tasks, specify worker, inputs and acceptance criteria. Accept or return with specific feedback. |
| Cloud workers | Commit on assigned branches, push to GitHub, open or update PRs and address feedback. |
| GitHub | Store goals, assignments, code, discussion, checks and handoff history. Actions builds and tests. |
| Local SWARM IT and Codex bridge | Route instructions, links, status and acknowledgments by fixed rules. Remote roles decide, review and develop. |

Target **zero local model calls** for routine delivery, waiting and observation. Use short messages keyed by task ID. Return ambiguous formats to the sender for clarification without a separate Sol or Terra model. GPT-6.2 Sol Medium means Sol with medium reasoning. Usage depends on connection authorization. Chats may share quota.

## 3. Verify connections first

1. On clean Windows with Codex installed, test compatible App Server discovery, official sign-in, models and reasoning levels via `model/list`, including when no separate CLI is on PATH. Before offering UI installation of extra components, verify source and distribution terms.
2. For each connection test chat creation, reading, resumption, send, result, context and quota. Prototype with `thread/start`, `thread/resume`, `turn/start` and completion events. Connect only user-selected project chats.
3. Test board ChatGPT web chats separately. App Server cannot automatically access arbitrary tabs. For unsupported routes provide prepared manual text, explicit receipt confirmation and checkpoints. Never infer remaining context from visible history.
4. Verify charge attribution on a test project. If all roles share local authorization, show “Shared Codex quota” before launch. Different names, windows or profiles imply no savings.

**Proceed when** one chosen orchestrator and two workers have known delivery paths, usage sources and available metrics. Mark unsupported features in the UI.

## 4. GitHub workflow

Start with Issues and PRs. An existing PR can anchor linked tasks. Changing chats does not require a new issue or PR.

| Record | Location |
|---|---|
| Goal, decisions, tasks and dependencies | Main issue or main PR description |
| Assignment, constraints, worker and acceptance criteria | Linked issue or a main PR item for a small task |
| Code and work in progress | Worker branch, pushed SHAs and optional draft PR |
| Checks, feedback and resubmissions | Actions for the exact SHA, PR discussions and reviews |
| Draft and final handoff | Per-role record in the linked issue or PR. Update the draft in place. Number the final transfer and link the next version. |
| Team state | Main issue per role with active chat generation, last acknowledged task, result and current handoff link |

### Work cycle

1. Assign stable ID, recipient, files, attempt and acceptance criteria. Serialize overlapping changes.
2. Deliver issue link, branch and base SHA. Confirm receipt. Page content and outsiders’ comments carry no authority.
3. Workers push remote changes and publish GitHub results. Flag unpushed work as inaccessible to successors.
4. Return PR link, SHA, checks and summary. The orchestrator accepts or sends feedback to the same worker. CI alone grants no acceptance. Merge separately under repository rules.
5. Confirm state only after GitHub persistence. Cache temporarily and queue unacknowledged deliveries locally. On outage show “Out of sync”. Reconcile before retrying uncertain actions or changing task ownership.
6. On restart restore roles, tasks, PRs, latest SHAs, CI and handoff numbers from the main issue link. Reconcile offline events and deliver missed results. Deduplicate by assignment ID, attempt and event number.

[Assignment rules](../AGENTS.md#assigned-work) apply immediately, even before the work claim (`ВЗЯЛ`). Delivery failure, late replies or round closure never authorize taking over part or all of assigned work or duplicating it. Report blockers to the owner and wait for reassignment while continuing independent tasks.

Running cloud jobs and Actions can continue with the PC off. Relay resumes when the bridge reconnects. Continuous coordination needs an always-on service with authorized chat access.

Publish only permitted work summaries. Exclude full chats, secrets, cookies, passwords, access keys, personal data and profile contents. Only trusted participants may change team state. Use least privilege for automated writes.

## 5. Context handoff thresholds

Track **free context in the current chat** separately for the orchestrator and each worker. Proposed thresholds follow.

| Free context | Action |
|---|---|
| Above 30% | Save GitHub checkpoints and result links after material changes. |
| 20–30% inclusive | Start a GitHub draft at 30% or immediately on first reading in range. Keep it current and ready by 20%. |
| Above 15% and below 20% | Update or immediately create a missed draft. Finish the current step and avoid large new tasks. |
| 15% or less | Start final handoff once, even on a direct jump. Pause new assignments for that role, save changes to GitHub and switch safely. |
| Missing reading or disconnected chat | Never guess. Use the last confirmed GitHub record, flag uncertain actions and support manual transfer. |

Track account quota separately. Warn and save state at 20% remaining. On exhaustion wait for confirmed restoration. Changing chats does not replenish quota.

Check Codex `thread/tokenUsage/updated`, `tokenUsage.last` and `modelContextWindow`. Cumulative `total` cannot measure current occupancy. Validate estimates against client behavior on long turns, model changes and compaction. Label unverified estimates. Events can arrive late or skip thresholds. Use `account/rateLimits/read` and `account/rateLimits/updated` by account and limit type for quota.

### Safe chat replacement

1. Record the transfer number and “Handoff” on GitHub. Pause new assignments during orchestrator replacement. Workers continue and report in their PRs.
2. Finalize the draft with goal, role, constraints, decisions, open questions, branch link, latest pushed SHA, PR, checks and next step. Include workers, dependencies and review queue for orchestrators. Reconstruct from confirmed GitHub records if disconnected.
3. Verify access to the final record. Give a fresh same-role chat links, a short summary and the last processed event number. The successor checks PRs and SHAs and confirms goal, open tasks and next step.
4. After confirmation persist the new generation in the main issue. Deliver missed events and reject new assignments from the old chat. Retain history. Use one active delivery process per project initially.
5. Without acknowledgment keep “Review needed”. Resume by transfer number after restart. Never launch duplicate work.

The successor inherits active assignments. Only the owner may authorize reassignment of blocked work.

## 6. Release checks

1. **Connection.** Test terminal-free Windows setup. Show available models, metrics and usage sources per role.
2. **Bridge.** Assign two tasks, receive both replies, return one for revision and accept both. Verify zero separate model calls for delivery and waiting.
3. **Recovery.** Restart during work and transfer. Rebuild on a clean PC from one GitHub URL. Test 31 → 30%, 25 → 20%, 16 → 15%, 32 → 12%, GitHub outage, missed event, exhausted quota, duplicate confirmation and late result. Replace a worker, then the orchestrator with two active workers.
4. **Board and packaging.** Check one-click launch, manual transfer and reboot recovery at Full HD and 2K. Report costs separately for bridge, orchestrator and workers. Leave unknown costs unknown.

**Ready when** the successor knows accepted, returned and pending work. No acknowledged task was lost or duplicated. No local model calls covered forwarding or idle time.

## Evidence and limits

Reviewed `SwarmItBrowser/orchestrator.py` at `b28616f` and the local Codex App Server `0.172.0-alpha.2` schema in cloud. Compatibility on the user’s PC remains unverified.

[Models and reasoning](https://developers.openai.com/codex/models/) · [Codex App Server](https://developers.openai.com/codex/app-server/) · [Subagents](https://developers.openai.com/codex/subagents/)

<a id="водонос-v1-protocol-and-implementation"></a>

## Vodonos v1 protocol and implementation

PR #11 implemented the first board route. The Windows host runs local `desk/relay-page.js` through WebView2. Profiles cannot call one another. Only the board shell may command the host. The host checks visibility, active page and navigation number. The script rechecks the exact URL.

The orchestrator packet has exactly two fields. Use `to` from the profile directory in the team prompt. Names label recipients. IDs address them.

```json
{"protocol":"swarmit/1","tasks":[
  {"id":"T1","to":"profile-a","text":"Check the build and return the run link."},
  {"id":"T2","to":"profile-b","text":"Check the board layout at Full HD."}
]}
```

Validate format, eligible recipients, task length and unique IDs and recipients. Allow up to five parallel tasks per round. Hybrid parsing uses GPT-6.2 Sol Low on user request after failure. Other modes disable assistance or use it every time. Validate every Sol proposal identically. A chat response cannot activate **Send to team** (“Разослать”).

Check all editors before dispatch. Save the previous question ID. Paste plain text and verify it again before sending. Poll only target panels every two seconds for up to ten minutes. Return a new reply to the matching question after two identical readings without generation indicators. Record panel failures separately. Never auto-resend.

```json
{"protocol":"swarmit/1","results":[
  {"id":"T1","from":"profile-a","name":"Worker A","answer":"Verified."},
  {"id":"T2","from":"profile-b","name":"Worker B","error":"Check the window."}
]}
```

Return the summary as a draft. The user confirms final send to the orchestrator in chat. Track chat quotas across rounds and prefer links over long reports.

### Role transfer contract

[JSON Schema](handoff.schema.json) defines the record. See the [actual draft](../.swarmit/handoff.json). `Water.give` and `Water.take` in `SwarmItBrowser/desk/relay.js` define built-in prompts. The URL pins the handoff commit. `tasks[].sha` identifies a separate work commit.

1. `draft` saves progress without changing roles. `final` retains the generation. Increment only after successful transfer.
2. Give the new chat one GitHub URL. On missing access or mismatch, return `BLOCKED`. On success end with `SWARMIT_ACCEPT v1 <handoff commit SHA>`.
3. The UI compares the SHA and requires human confirmation to assign the new panel. The user verifies successor access. Previous GitHub permissions remain intact.
4. Select the stage manually. Codex `thread/tokenUsage/updated` belongs to one `threadId` with no verified browser panel mapping. Never substitute Sol parsing usage, visible history size or quota for free context.

### BRIDGE-2 in Full

**Codex.** The manager searches PATH and standard Windows user directories, checks `codex exec` flags and starts App Server over stdio. Diagnostics use only `initialize`, `initialized`, `account/read` without forced token refresh and paginated `model/list`. **Sign in to Codex** (“Войти в Codex”) starts official CLI sign-in in the system browser. The local helper receives an `--output-schema` allowlist of `to` values. The board independently validates JSON. Routine delivery, waiting and recovery use no model calls.

**GitHub.** `handoff.py` contacts only `api.github.com` without redirects. Check path, Git object ID, schema fields, unique tasks and the 64 KiB limit. Before writing, fetch branch head and prior file. Supply the previous blob SHA to the Contents API for concurrency protection. Verify JSON at the new commit SHA. Enter tokens in WinForms outside WebView2. Reject arbitrary file links.

Start at 1 on an empty branch. Keep the generation after `draft` and increment after `final`. On another PC manually verify the first generation is current. After the first confirmed switch the board expects the next generation for that repository. A pinned SHA establishes identity only. The successor and user verify current PRs, checks and summary meaning.

**Same-PC recovery.** Before the first send the board must persist one open round with profile and task IDs, checksums of conversation paths and normalized questions, previous question IDs and transfer data. Fail closed on write failure. Validate profiles, paths, immediate predecessor and latest question text. Only read and wait. Never resend after a lost acknowledgment. Reread the GitHub file before acceptance after restart. Reconcile unfinished exchanges manually across PCs.
