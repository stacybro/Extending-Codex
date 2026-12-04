# System architecture

The task core, local JSON adapter, stdio MCP adapter, optional Drive adapter, and Codex TaskHub Board are implemented. Local storage remains the default for the main task server. The Drive adapter has passed mocked tests and disposable MCP checks with two accounts on one computer. The board has passed disposable local MCP protocol tests; its latest interactive layout and writes in Codex remain to be verified.

## Components and data flow

```text
Codex natural language -> task MCP tools -> task core -> storage interface
Codex TaskHub Board -> board MCP tools ---^       -> local file or Google Drive
Explicit scheduling request -> Calendar adapter (later)
```

The task core owns task identity, fields, and create, list, update, complete, and reopen operations. The main MCP server gives Codex four structured actions; the board MCP server calls the same core through its own view tools. The core receives a store with `read()` and `transact(transform)` methods; JSON and Drive storage implement it. Drive mode reads and validates one shared file, saves a local backup, checks its Drive version immediately before writing, and stops on a known newer version. That check does not eliminate the read-check-write race or make `transact` atomic across devices. Calendar events and notifications require an explicit scheduling request and are outside task CRUD.

## Local data contract

Each task has a UUID v4 `id`, nonempty `title` (1–200 characters), `notes` (at most 10,000 characters), optional `dueDate` as `YYYY-MM-DD` or `null`, optional local `dueTime` as `HH:mm` or `null`, `status` (`open` or `completed`), UTC ISO `createdAt` and `updatedAt` timestamps, and a positive `revision`. A due time requires a due date; neither schedules an event. The version 3 file stores `version`, `storeRevision`, `tasks`, and an operation ledger. Valid version 1 and 2 files are read without modification and migrated on the first successful write. Every write has a stable UUID operation ID; update, complete, and reopen compare the task revision and return the current task on conflict. The board's history uses `updatedAt` as last changed because the schema has no completion timestamp.

The JSON adapter writes and syncs a sibling temporary file, preserves the previous valid primary as `.bak`, and atomically renames the new file over the primary. It serializes calls within a process. An exclusive `.lock` file rejects overlapping writes from separate processes; a crash can leave a stale lock that requires manual inspection. This local lock does not establish cloud concurrency. Corrupt primary data is never treated as an empty list. If the primary is missing while a backup exists, recovery is required instead of creating an empty store. Recovery is manual after inspecting the backup.

## Future cross-device access

Google Drive mode uses one regular JSON file rather than `appDataFolder`. The primary setup uses the same personal Google account and file ID on both computers; each installation authorizes the Desktop OAuth client using `drive.file` and selects the file through Google Picker. Different Codex/ChatGPT accounts can launch those installations. The optional second-Google-account configuration was verified with disposable data on one computer. Phase B implements online-only best-effort version checks and local backups with documented manual restore. Simultaneous writes can still lose an update; the user accepts this for a single-user app. The production Drive task store is in use on this computer; version 3 migration and cross-device behavior remain unverified.

## Code layout

`packages/core/` holds task behavior and storage adapters; `integrations/codex/` holds the chat MCP adapter; `integrations/board/` holds the Codex Board; `integrations/drive/` handles OAuth token loading; `tests/` holds verification.

See [ADR 0001](../decisions/0001-separate-task-core-from-integrations.md) for the boundary decision, [ADR 0004](../decisions/0004-single-drive-file.md) for the revised Drive plan, [Drive storage setup](google-drive-storage.md) for operation and recovery, [Milestone 3 acceptance](milestone-3-acceptance.md) for the two-computer checks, and [the roadmap](../roadmap.md) for sequencing.
