# ADR 0005: Personal-mode OAuth for the production Drive store

**Status:** Accepted; production OAuth, Drive read access, and Codex MCP listing verified.

## Context

The first Drive integration used an External Google OAuth app in Testing and a disposable JSON file. The user now wants one personal Google account on all computers and a separate production task file. Google documents that Testing authorizations using `drive.file` expire after seven days. The existing personal token has expired.

## Decision

Use a new Google Cloud Personal-mode application with a Desktop OAuth client and `drive.file` scope. The Google account that creates the app will authorize TaskHub on each computer. Use a new regular JSON file in that account's Drive, starting with an empty version 2 task document. Keep OAuth credentials, tokens, prepared task data, and backups outside Git. Preserve the two existing local tasks and the disposable Drive file without merging either into production.

## Alternatives and tradeoffs

- Publishing the existing External app In production could avoid the Testing token expiry, but it has a broader potential audience and may require verification. The user chose Personal mode for this single-account application.
- Personal mode cannot authorize a second Google account and cannot be converted from the existing External project. If multi-account access becomes necessary, use a separate External project and reassess authorization.
- The Drive adapter still uses best-effort version checks, not atomic conditional writes. Simultaneous edits can lose an update; this remains an accepted single-user limitation.

The user created the new OAuth client and empty Drive file. A read-only check verified a version 2 store with zero tasks and store revision zero. A fresh Codex chat then listed zero tasks through the registered production Drive MCP server. No production write or second-computer access has been verified.
