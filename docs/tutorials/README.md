# Extending Codex: Building Custom Tools, Skills, and Integrations

TaskHub is the example for this four-chapter series. Start with [Chapter 1](01-understanding-codex-extensibility.md) if Codex extensions are new to you. Chapters 2 and 3 build a local task manager; Chapter 4 connects it to Google Drive. You can skip the hands-on steps on a first reading.

## Complete core series

1. **[Understanding Codex Extensibility](01-understanding-codex-extensibility.md)** — project instructions, skills, MCP, APIs, persistence, and enforcement boundaries.
2. **[Building Your First Codex MCP Server: A Task Manager from Scratch](02-building-your-first-mcp-server.md)** — reproduce the verified local task core, JSON store, MCP tools, and tests.
3. **[Building Reliable MCP Tools: Revisions, Idempotency, and Recovery](03-building-reliable-mcp-tools.md)** — evolve the local workflow using Milestone 2 revisions, operation IDs, migration, validation, and recovery.
4. **[Connecting a Codex MCP Server to Google Drive](04-choosing-cloud-storage.md)** — reproduce Milestone 3 `bd13797` with one personal Google account and one disposable JSON file. Cross-account sharing is optional; second-computer use remains untested.

## Code and verification

Chapter 2 reproduces local milestone `29a1fea`. Chapter 3 adds the local write protections from `1ee220c`. Chapter 4 uses the Drive integration from `bd13797`. The [development journal](../development-journal.md) records the checks for each milestone.

Drive was tested with disposable data on one computer. Real-task migration and use on a second computer remain untested.

Cross-account sharing and Google Picker troubleshooting are in [Chapter 4's optional section](04-choosing-cloud-storage.md#optional-another-google-account).

## Future Extensions

Google Calendar scheduling and notifications could become a standalone **Additional Functions** tutorial after implementation and explicit-request behavior are verified. They are outside the four-chapter core series.
