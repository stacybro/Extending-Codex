# Development journal

Record dated, factual milestones, problems, solutions, and verification here. Do not add entries for planned work as though it has happened.

## 2026-11-07 — Project initialization

- Inspected the TaskHub folder. It contained an existing Git repository with no commits and no project files.
- Added project instructions, architecture documentation, a decision record, and the tutorial outline.
- Application functionality and tests have not been created or run.

## 2026-11-07 — Documentation layout update

- Added a proposed system overview and implementation roadmap.
- Moved the existing proposed ADR into `docs/decisions/` and updated project instructions and links to use that location.
- Clarified that the first implementation is a local Codex task workflow using MCP. No application code or dependencies were added; no application tests were run.

## 2026-11-07 — Local implementation in progress

- Added the task core, version 1 JSON file adapter, and four MCP stdio tools. Added Node tests for operations, validation, missing IDs, concurrent changes through one store, MCP discovery, and persistence across a server restart.
- Initial test run failed with `EPERM` during file rename in the sandbox temporary directory. Moving test fixtures under ignored `.taskhub/test/` resolved that case, but rapid replacement in the OneDrive workspace also produced `EPERM`. Added bounded retry around rename; the next `npm test` run passed 4 tests, 0 failed.
- `node --check integrations/codex/server.js` passed. Codex host registration and natural-language prompts have not been tested. No cloud or cross-device behavior was tested.
- Another Codex conversation is editing `docs/tutorials/`; this implementation did not edit those files. No commit, push, or publication was performed.

## 2026-11-07 — Local Codex integration verified

- Registered the local MCP server in Codex with `TASKHUB_DATA_FILE` set to the ignored `.taskhub/tasks.json` file. Confirmed the registration was enabled and exposed `list_tasks`, `create_task`, `update_task`, and `complete_task`.
- `list_tasks` initially returned `[]`. An explicit request to add “Review the Chapter 1 tutorial” created one open task with a UUID and no due date. A subsequent list returned that task.
- An explicit request to change its description updated its `notes` to “Review and approve Chapter 1.” A later list returned the updated value. An explicit completion request set its status to `completed`; a final request for open tasks returned none.
- Discussion of “Buy groceries” as a tutorial example did not invoke `create_task`. The later list contained only the completed Chapter 1 task, so no example task was saved.
- These were local, single-device checks. Google Drive, Google Calendar, cross-device access, and concurrent writers remain unverified. No tutorial files were changed by this conversation.

## 2026-11-07 — Reliable local write contract in progress

- Added version 2 validation and in-memory reading of version 1 data, with migration on the first successful write. Added per-task revisions, stable operation IDs for all writes, conflict responses, a durable operation ledger, and structured MCP success and error bodies.
- Added an exclusive local lock file, previous-file backup, explicit backup inspection, and errors for corrupt or missing primary data when a backup exists. A stale lock requires manual inspection. No automatic backup restoration was added.
- Ran `npm test`: 10 tests passed, 0 failed. Tests cover core operations, MCP discovery and restart, version 1 migration, idempotent retries, conflicts, malformed data, lock rejection, persistence failure, and uncertain-outcome resolution with a test store.
- The changed MCP tool schemas and natural-language behavior have not yet been checked in a fresh Codex connection. Google Drive, Calendar, authentication, and cross-device behavior were not implemented or tested.

## 2026-11-07 — Reliable local write contract verified locally

- Reran `npm test` after recovery and response-shape changes: 10 tests passed, 0 failed. An initial MCP assertion expected an absent `isError` field, but the new response explicitly returns `false`; corrected the assertion and reran the suite successfully.
- A first fresh Codex CLI run discovered TaskHub and listed tasks but could not create its test task because its `approval: never` policy rejected the write. No task was created by that run.
- Reran a fresh Codex CLI session with automatic approval handling and an isolated ignored `.taskhub/test/manual-v2.json` data path. It invoked `create_task`, `list_tasks`, `update_task`, `list_tasks`, `complete_task`, and `list_tasks`. The final file held one completed “Milestone 2 verification” task with notes “Verified via Codex,” revision 3, and three operation ledger entries. Discussion of “Buy groceries” as a hypothetical example did not create a task.
- The manual run used isolated local data and did not test migration of the user's primary task file, Google Drive, Calendar, authentication, cross-device access, or cloud conditional writes. No tutorial files were modified and no commit or push was made.
- Read the existing primary version 1 task file with the new adapter without modifying it. Validation succeeded and returned one task in the version 2 in-memory shape. The file remains version 1 on disk; its first-write migration was tested with an isolated fixture, not on the primary file.

## 2026-11-07 — Concurrent local data change observed during commit review

- Before the Milestone 2 commit, the ignored primary `.taskhub/tasks.json` was found at version 2 with two tasks and two operation records. It had been version 1 with one task at the earlier read. The original Chapter 1 task's ID, title, notes, due date, status, and timestamps were still preserved; its revision was 1. The source of the intervening writes was not established. The primary data was not modified during this review.
- At the user's request, saved an ignored local snapshot of that version 2 file and converted the primary file back to version 1, preserving both task records and their fields. Verified the primary file reports version 1 and two tasks. The version 2 operation ledger remains only in the ignored snapshot; the version 1 format cannot retain it.

## 2026-11-09 — Drive Phase A connectivity verified

- The user created Google Cloud project `taskhub-drive-poc`, enabled Google Drive API and Google Picker API, configured an External OAuth consent screen with personal and work test users, selected only `drive.file`, and created a Desktop OAuth client. The credential file was saved outside the repository. The user completed both account consent flows without sharing credentials in chat.
- Added an isolated Node probe under `experiments/drive-connectivity/`; it does not import the TaskHub application, use the real task file, or add dependencies. Tokens and the disposable file ID are kept under the user's local application-data directory, outside Git. `node --check` passed; the status command initially reported both accounts unauthorized.
- Personal account: created `taskhub-drive-poc.json`, read expected `counter: 0`, updated it once, and read back `counter: 1`. The user shared this file with the work account as Editor and confirmed the work account could open it in the Drive browser UI.
- Work account: OAuth authorization succeeded, but a Drive API read initially returned 404. After the user selected the file through Google Picker, the API read succeeded, an update produced `counter: 2`, and a personal-account API read confirmed `counter: 2`. This verified cross-account access on one computer, not cross-device synchronization.
- A sandboxed API call first failed DNS resolution; an approved unsandboxed call succeeded. No TaskHub cloud adapter, version check, backup, migration, or real task-data access was tested. The existing local TaskHub integration remains unchanged. A separate pre-existing README modification was left untouched. No tutorial file, commit, push, or publication was made.
- After documenting the result, `npm test` passed all 10 local tests, `node --check experiments/drive-connectivity/drive-poc.mjs` passed, and `git diff --check` found no whitespace errors. These checks do not establish two-device behavior.

## 2026-11-09 — Drive Phase B implementation and disposable MCP verification

- Added `TASKHUB_STORAGE=local|drive`, defaulting to local. Drive mode uses the existing task core and four MCP tools, a Drive adapter, a Desktop OAuth token provider, and a reusable OAuth/Picker setup command. The adapter reads and validates the remote version 2 JSON for each operation, saves a validated local backup before changed writes, and checks Drive `version` immediately before upload. A known version mismatch stops the write. Upload timeouts and ambiguous responses return `OUTCOME_UNKNOWN`; the core checks the durable operation ledger instead of blindly uploading again.
- Created a separate empty `taskhub-drive-integration-test.json` file in the personal Drive account. The user shared it with the work account as Editor and selected it in Google Picker under the work account. No real TaskHub task file was connected or migrated. OAuth files and backups remained under local application data outside Git.
- An MCP protocol harness exposed the same four tool names and performed list, create, update, complete, and list with the personal account, then with the work account. Each account's final list contained both completed disposable verification tasks; a repeated run used the same operation IDs and did not add tasks. One personal completion and one work update initially stopped with `DRIVE_CHANGED`; reloading and retrying with the same operation ID after confirming the task revision had not changed succeeded. This is a single-computer, two-account check, not a separate-device or concurrent-write test.
- The mocked Drive adapter and token-provider tests, together with all prior local tests, passed 21/21 in the final run. Syntax checks passed for the changed JavaScript files, and `git diff --check` found no whitespace errors. The latest personal and work local backups each validated as version 2 data using `integrations/drive/validate-backup.js`. No tutorial files were modified by this conversation; concurrent tutorial edits were preserved. No commit, push, or publication was performed.

## 2026-11-09 — Two-computer acceptance plan revised

- The user chose one personal Google account for TaskHub on both computers. Different Codex/ChatGPT accounts may still be used. The same disposable Drive JSON file ID will be configured on both; cross-account file sharing is no longer needed for the main setup. The prior personal/work account test remains historical and optional.
- Updated the setup and acceptance documents for natural-language operations and visibility in both directions. The Drive adapter, version checks, backups, errors, and four MCP tools were not changed. Two-computer acceptance has not yet been run; no real tasks were connected or migrated. No tutorial files, commit, push, or publication were changed by this revision.

## 2026-11-09 — Milestone 3 local acceptance smoke test

- The user deferred second-computer acceptance and chose one personal Google account as the primary setup. The optional two-account procedure was moved to an advanced section. No application behavior changed for that decision.
- An ephemeral Codex CLI session used an isolated `taskhub_drive` MCP configuration pointing only to the disposable version 2 Drive file. The first attempt in the sandbox could not open Codex's state database; an approved unsandboxed run succeeded. The existing local `taskhub` registration was not changed.
- Codex called `create_task`, `list_tasks`, `update_task`, `list_tasks`, `complete_task`, and `list_tasks` for one explicitly requested disposable task. It generated operation IDs and used current revisions 1 and 2 without asking the user. The final task was completed at revision 3 with updated notes. It discussed “Buy groceries” as hypothetical and made no create call for it; the final list contained no example task.
- This test confirms natural-language use on one computer with the personal Google account. It does not verify cross-device access, simultaneous writes, or migration of real task data. After the documentation update, `npm test` passed 21 tests with 0 failures; JavaScript syntax checks passed; `git diff --check` found no whitespace errors. A targeted scan of the Milestone 3 files found no credential, token, API-key, or private-key values. The commit review excludes README and tutorial edits made outside this milestone.

## 2026-12-01 — Production Drive cutover preparation

- The user chose an empty production task store and a new Google Cloud Personal-mode OAuth app using the same personal Google account across computers. No production OAuth project or Drive file has been verified yet.
- The current local `.taskhub/tasks.json` is version 1 with two tasks; it was read only and remains separate. The earlier proof-of-concept personal OAuth authorization is expired. The disposable Drive file was not accessed or changed.
- Added a preparation command that validates a source document, migrates version 1 in memory if selected, refuses to overwrite its output, and writes only outside the repository. Prepared an empty version 2 JSON document with zero tasks under the user's local AppData `TaskHub\production` directory. No Drive file was created or uploaded by that command.
- Changed Drive OAuth and backup defaults from proof-of-concept paths to a separate production directory, and added a read-only Drive check command. Existing local-mode behavior was not changed. The production cloud setup and Codex Drive registration remain to be completed and checked.
- Ran `npm test`: 23 tests passed, 0 failed, including two new preparation tests for version 1 migration, output preservation, and corrupt-source rejection. JavaScript syntax checks passed for the changed scripts and server; `git diff --check` found no whitespace errors. Confirmed the prepared production file has version 2 with zero tasks and the unchanged local file has version 1 with two tasks. No credential or task-data file was staged.

## 2026-12-01 — Production Drive read access verified

- The user created a new Personal-mode Google Cloud project and Desktop OAuth client, enabled Google Drive API and Google Picker API, added `drive.file`, uploaded the empty version 2 JSON as a regular Drive file, and selected it with the personal account through Google Picker. OAuth credentials and state are in local AppData outside the repository.
- The first read-only check returned HTTP 403 with `accessNotConfigured`. A second check reported `SERVICE_DISABLED`. The production OAuth client's project was different from the earlier proof-of-concept project; after enabling Google Drive API on the OAuth client's project, the check returned `ok: true`, zero tasks, store revision zero, and Drive file version 5. The check did not write task data.
- Expanded the read-only diagnostic to classify Google 403 responses without printing raw API messages, file IDs, or OAuth values. Production MCP registration, natural-language listing, writes, backups, and access from a second computer are still unverified. The existing local TaskHub data and disposable Drive file were not changed.
- The user registered a separate global `taskhub_drive` MCP server. A filtered `codex mcp list --json` check confirmed it is enabled, runs this repository's server through Node, uses Drive mode with the personal account, and has a file ID plus explicit credential, state, and backup paths. The file ID and path values were not printed. The existing local `taskhub` entry remains present. A fresh Codex chat has not yet listed production tasks through the new MCP entry.
- Reran `npm test`: 23 passed, 0 failed. `node --check` passed for the read-only diagnostic, and `git diff --check` found no whitespace errors. These local checks do not verify production MCP tool invocation or Drive writes.
- In a fresh Codex chat, the user asked `taskhub_drive` to list tasks. The read-only request succeeded and returned an empty list. No production task was created or changed. This verifies Codex tool invocation and Drive reading on this computer; production writes, backup creation, and second-computer access remain unverified.
- The user chose one TaskHub connection for all future tasks. Removed the old local-only `taskhub` MCP registration, copied the verified production Drive settings to a new `taskhub` registration, verified its entry point, Drive mode, personal account, file ID presence, and matching credential/state/backup paths, then removed the duplicate `taskhub_drive` registration. A final filtered MCP list showed `taskhub` present in Drive mode and `taskhub_drive` absent. The old local task data file was not deleted or migrated. Existing chats may retain earlier tool connections; a fresh chat is required to verify the renamed production tool.
## 2026-12-02 — TaskHub Board moved into application development

- Moved the experimental board source into `integrations/board`, removed the “Stored in Google Drive” label, and added a Complete button backed by the existing TaskHub core. The board sends a UUID operation ID and displayed revision, retains the operation ID after uncertain outcomes, and refreshes after success or conflicts.
- Added a Windows installer that copies the existing production TaskHub Drive MCP configuration into a `taskhub_board` registration without printing sensitive values. Ran it locally and verified the enabled registration points to `integrations/board/server.js` in Drive mode with the required settings present. The ignored UI probe and its sample data remain separate.
- Added a disposable local MCP protocol test covering board resource content, listing, completion, idempotent retry, stale revision conflict, and persistence. `npm test` passed 24/24 tests. JavaScript syntax checks passed. This does not verify interactive rendering or Drive completion through Codex; those checks are still pending.
- Replaced the Complete button with a clickable circle for open tasks, then rebuilt the board bundle. `npm test` passed 24/24 tests. Interactive clicking in Codex was not checked in this revision.
- Changed the board resource URI from `board-v1.html` to `board-v2.html` so a newly connected Codex session requests the revised UI instead of reusing the earlier resource identity.
- Changed the circle into a two-way status toggle: empty completes, filled reopens. Added a `TaskHub.reopen` core operation and a board-only `board_reopen_task` MCP tool; the four existing chat tools remain unchanged. The board resource is now `board-v3.html` for the revised UI.
- Rebuilt the widget and ran `npm test`: 24 passed, 0 failed. The board test covers completion, reopening, idempotent retries, stale-revision conflicts, and persisted status using disposable local data. JavaScript syntax checks and `git diff --check` passed. Interactive Codex clicking and production Drive writes remain unverified for this revision.
- Compared TaskUI's Angular task list, details, form, and history screens with the TaskHub schema. Built a TaskUI-inspired split view with open and overdue groups, task details, create/edit forms for existing fields, and searchable completed history. Priority, recurrence, start times, drag ordering, and deletion were deferred by user choice because they need new TaskHub data contracts. The history labels `updatedAt` as last changed rather than presenting it as a completion timestamp.
- Added board-only create/update tools that call the existing TaskHub core. The disposable MCP protocol test covers both, including idempotent create and a stale edit conflict; the existing four chat tools are unchanged. No production task data was written by these checks.
- Rebuilt the TaskUI-inspired board bundle. `npm test` passed 24/24, including board create, update, complete, reopen, retry, invalid input, and conflict checks against disposable local data. JavaScript syntax checks and `git diff --check` passed. The new split layout has not been visually checked inside Codex; no production Drive write was made.
- Removed both “My Tasks” labels from the board, moved the update status, Refresh control, and open-task count into its top bar, and replaced the three-bar mark with a task-list SVG. Kept the full status message available as a tooltip when the header truncates it on a narrow view. Bumped the board resource URI so a newly connected Codex session loads the revised UI.
- Restored the task-list section separator under Overdue with the label “Current Tasks,” while leaving the redundant page-level “My Tasks” heading removed. Bumped the board resource URI for the new view.

## 2026-12-03 — Optional due time and Board countdown

- Added optional `dueTime` and version 3 task records. Version 1 and 2 files are normalized in memory and remain unchanged until a successful write. Legacy operation signatures and results remain intact so existing operation IDs still return their original result. Clearing a due date clears its time.
- The Drive adapter now backs up the validated original document before uploading an updated one. For a version 2 source, that backup remains version 2; the existing best-effort Drive version check and uncertain-outcome handling remain in place. No production Drive task file was written during implementation.
- Extended the existing four chat tools and the Board create/edit tools to accept `dueTime`. The Board shows a compact days/hours badge, groups timed overdue tasks at their deadline, and recalculates visible badges once a minute without reading Drive. Date-only tasks retain their previous calendar-day behavior.
- Rebuilt the Board bundle and ran `npm test`: 29 passed, 0 failed. Tests covered version 1 and 2 migration, preservation of the original version 2 backup, legacy operation-ID retry, invalid and cleared times, malformed version 3 records, MCP create/list/update/complete, Board create/update, and countdown boundaries. Syntax checks passed for changed JavaScript files; `git diff --check` found no whitespace errors. The suite used temporary local files and mocked Drive responses. Interactive Codex rendering, a disposable live Drive migration, and production Drive migration were not run. No tutorial file or production Drive task data was changed by these checks.
