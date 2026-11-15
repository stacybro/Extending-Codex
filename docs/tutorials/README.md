# Extending Codex: Building Custom Tools, Skills, and Integrations

TaskHub is the example for this five-chapter series. Start with [Chapter 1](01-understanding-codex-extensibility.md) if Codex extensions are new to you. Chapters 2 and 3 build a local task manager; Chapters 4 and 5 add Google Drive. You can skip the hands-on steps on a first reading.

## Complete core series

1. **[Understanding Codex Extensibility](01-understanding-codex-extensibility.md)** — project instructions, skills, MCP, APIs, persistence, and enforcement boundaries.
2. **[Building Your First Codex MCP Server: A Task Manager from Scratch](02-building-your-first-mcp-server.md)** — reproduce the verified local task core, JSON store, MCP tools, and tests.
3. **[Building Reliable MCP Tools: Revisions, Idempotency, and Recovery](03-building-reliable-mcp-tools.md)** — evolve the local workflow using Milestone 2 revisions, operation IDs, migration, validation, and recovery.
4. **[Choosing Cloud Storage for a Codex MCP Integration](04-choosing-cloud-storage.md)** — Google Drive versus Google Cloud, the architecture, OAuth roles, storage limits, and expected costs.
5. **[Integrating Google Drive with a Codex MCP Server](05-integrating-google-drive.md)** — reproduce Milestone 3 `bd13797` with one personal Google account and one disposable JSON file. Cross-account sharing and Picker troubleshooting are optional. Second-computer use remains untested.

## Code and verification

Chapter 2 reproduces local milestone `29a1fea`. Chapter 3 adds the local write protections from `1ee220c`. Chapter 5 uses the Drive integration from `bd13797`. The [development journal](../development-journal.md) records the checks for each milestone.

Drive was tested with disposable data on one computer. Real-task migration and use on a second computer remain untested.

Cross-account sharing and Google Picker troubleshooting are in [Chapter 5's optional advanced section](05-integrating-google-drive.md#optional-advanced-another-google-account).

## Future Extensions

Google Calendar scheduling and notifications could become a standalone **Additional Functions** tutorial after implementation and explicit-request behavior are verified. They are outside the five-chapter core series.
