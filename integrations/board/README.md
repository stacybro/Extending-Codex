# TaskHub Board

The board is an MCP App inside Codex. It reads the same TaskHub store as the four chat tools. Its split list and detail layout follows TaskUI. You can create and edit task names, descriptions, and optional due dates and times in the detail pane. The compact badge shows days or hours until or since a deadline and updates once a minute while visible; date-only tasks retain calendar-day behavior. Click an empty circle to complete a task or a filled circle to reopen it. Task History lists completed tasks and searches their names and descriptions. Refresh reads changes made elsewhere.

TaskUI's priority, recurrence, start times, drag ordering, and deletion are outside this board pass because TaskHub's current schema does not hold them. Task History shows the last changed date; TaskHub does not store a separate completion timestamp.

Due time uses the computer's local clock. A time requires a due date. Clearing the date also clears the time. Date-only tasks remain due through their calendar date, and the badge refreshes from the clock without a Drive read. A due date or time never schedules a calendar event.

Install dependencies with `npm ci` from the repository root. This builds `widget.bundle.js` locally. Keep the generated bundle out of Git.

On Windows, after configuring the production `taskhub` MCP server, run:

```powershell
.\integrations\board\install.ps1
```

The installer copies the existing `taskhub` Drive configuration to `taskhub_board`; it does not print the file ID or OAuth values. Open a new Codex chat, invoke `taskhub_board.show_task_board`, and use the board's Refresh button. The direct MCP registration is the supported entry point for this version. The earlier local UI probe remains an ignored experiment and is not part of this integration.

For disposable local testing, set `TASKHUB_STORAGE=local` and `TASKHUB_DATA_FILE` to an isolated JSON path, then run `npm run start:board`. Never point a test at the production Drive file. `npm test` exercises the board MCP tools with a temporary local store; it does not prove interactive rendering in Codex or a production Drive write.

The board uses the same best-effort Drive version check and backup adapter as the main MCP server. A conflict requires reviewing the refreshed task before another action. Uncertain status retries reuse the same operation ID. An uncertain form save can be retried with unchanged values and the same operation ID; changing the values is blocked until that outcome is resolved. Concurrent Drive writes can still lose an update because Drive does not provide an enforceable content compare-and-swap for this design.
