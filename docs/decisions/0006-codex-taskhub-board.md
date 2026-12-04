# ADR 0006: Codex TaskHub Board

**Status:** Implemented locally; Codex UI verification pending.

## Decision

Move the read-only MCP Apps probe into `integrations/board` as a tracked Codex interface. Keep the existing TaskHub core and Drive adapter. The board reads tasks and lets users complete open tasks with an empty circle or reopen completed tasks with a filled circle. Its TaskUI-inspired split view supports explicit form submissions for create and edit, plus a searchable completed history. Writes use the displayed revision where applicable and a UUID operation ID; an uncertain retry retains that ID. It never creates tasks from displayed text. The Drive provider label is removed because the board works with either configured storage adapter.

## Alternatives and tradeoffs

- A standalone dashboard would add a second primary interface and browser setup. Codex already rendered the experimental MCP App, so the board remains inside Codex.
- The main task MCP server could serve the board resource, but a separate board server keeps the four existing tool names and their workflow unchanged.
- The board is manually refreshed. It has no background sync or push notifications. It shares the existing best-effort Drive version check, backups, and unresolved simultaneous-write race.
- The current installer copies the existing Drive configuration into a separate MCP registration. It is Windows-specific and requires a new Codex chat for tool discovery. Interactive rendering and production writes are not established by the local protocol test.
- TaskUI's priority, recurrence, scheduling, ordering, and deletion need schema and behavior decisions. This pass uses TaskHub's title, notes, due date, and status fields. The completed history has no completion timestamp; it displays the last changed date.
