# Google Drive storage setup and recovery

For a step-by-step first installation or additional-computer installation on Windows, macOS, or Linux, see the [TaskHub installation guide](../install-taskhub.md).

TaskHub defaults to local JSON storage. Drive mode uses one regular JSON file in the user's personal Google Drive and never falls back to local storage. The file may contain a valid TaskHub version 1, 2, or 3 document; current writes save version 3. The local `.taskhub/tasks.json` remains separate; switching storage modes does not migrate it.

## Create the production store

For a single personal Google account, create a **new Personal-mode** Google Cloud project and a **Desktop app** OAuth client using Google's [Personal-mode onboarding](https://support.google.com/cloud/answer/15544987). Enable the Google Drive API and Google Picker API for that project, and add only the `drive.file` scope. Personal mode is limited to the Google account that creates the project; it cannot be converted from the earlier External test project. Download the Desktop OAuth JSON to `%USERPROFILE%\AppData\Local\TaskHub\production\oauth-client.json`. Never put this file in Git or task data. The existing proof-of-concept project and disposable Drive file remain separate.

Prepare a new empty version 3 document from the repository root:

```powershell
node integrations/drive/prepare-production.js empty "$HOME\AppData\Local\TaskHub\production\taskhub.json"
```

This command refuses to overwrite an existing file. To prepare a copy of local tasks instead, explicitly pass the local JSON path as the first argument; it validates and migrates version 1 or 2 data in the new output without changing the source. Upload the prepared JSON through your personal Google Drive as a **regular file**, not a Google Docs file. Keep its file ID outside Git. Confirm it has MIME type `application/json` before using the adapter. Do not reuse the disposable integration-test file.

## Configure an authorized computer

Use a Desktop OAuth client with `drive.file` scope, as described in [ADR 0004](../decisions/0004-single-drive-file.md). Set `TASKHUB_DRIVE_ACCOUNT=personal` and `TASKHUB_DRIVE_FILE_ID` to the TaskHub JSON file ID. Authorize with `node integrations/drive/authorize.js auth`, choosing the **personal Google account** in the browser. Then select that file with `node integrations/drive/authorize.js pick`. These commands use Desktop OAuth with PKCE; never paste the printed URL or callback code into chat. Keep OAuth state and backups local. Codex/ChatGPT account sign-ins do not determine Google Drive authorization.

`personal` is a local token-slot label, not a verified Google identity. Confirm that the browser uses the intended personal Google account. The `drive.file` scope alone does not authorize TaskHub to inspect the account's email address.

Set the following environment variables for the MCP server process. Use absolute paths for the credential, state, and backup settings. The defaults shown are for the current Windows installation; the OAuth files and backups live outside Git.

| Setting | Value |
| --- | --- |
| `TASKHUB_STORAGE` | `drive` to use Drive, or `local` (the default) |
| `TASKHUB_DRIVE_FILE_ID` | The new production TaskHub JSON file ID |
| `TASKHUB_DRIVE_ACCOUNT` | `personal` |
| `TASKHUB_DRIVE_CREDENTIALS_FILE` | Defaults to `%LOCALAPPDATA%\TaskHub\production\oauth-client.json` |
| `TASKHUB_DRIVE_STATE_FILE` | Defaults to `%LOCALAPPDATA%\TaskHub\production\oauth-state.json` |
| `TASKHUB_DRIVE_BACKUP_DIR` | Defaults to `%LOCALAPPDATA%\TaskHub\production\backups` |

Use one `taskhub` MCP registration in Drive mode for normal use. The four tool names remain `list_tasks`, `create_task`, `update_task`, and `complete_task`. The old local data file remains on disk but is not connected to Codex. In local mode, `TASKHUB_DATA_FILE` retains its existing meaning. In Drive mode, it is ignored. A missing Drive configuration, offline network, expired authorization, unreadable file, or invalid task JSON fails the operation without switching stores. Set all credential, state, and backup paths explicitly to absolute paths in Codex's MCP configuration because the host process may provide a different `LOCALAPPDATA` value.

For a PowerShell process launched by an MCP host, set `TASKHUB_STORAGE='drive'`, `TASKHUB_DRIVE_FILE_ID='<FILE_ID>'`, and `TASKHUB_DRIVE_ACCOUNT='personal'`. Set the three absolute file/directory paths above when their defaults do not match the machine. To return that MCP registration to local storage, remove `TASKHUB_STORAGE` or set it to `local`; set `TASKHUB_DATA_FILE` explicitly if its local path should not depend on the host's working directory. Restart the MCP process after changing its environment.

On Windows, use these commands from the repository root after uploading the production JSON and copying its file ID from Drive. Replace the placeholder locally; do not paste the file ID or OAuth URL into chat. The OAuth commands require browser interaction with the personal Google account.

```powershell
$env:TASKHUB_DRIVE_FILE_ID = '<production-file-id>'
$env:TASKHUB_DRIVE_ACCOUNT = 'personal'
$env:TASKHUB_DRIVE_CREDENTIALS_FILE = "$HOME\AppData\Local\TaskHub\production\oauth-client.json"
$env:TASKHUB_DRIVE_STATE_FILE = "$HOME\AppData\Local\TaskHub\production\oauth-state.json"
$env:TASKHUB_DRIVE_BACKUP_DIR = "$HOME\AppData\Local\TaskHub\production\backups"
node integrations/drive/authorize.js auth
node integrations/drive/authorize.js pick
node integrations/drive/check-production.js
```

The check prints only the task count, store revision, and Drive version. Expect zero tasks and store revision zero before making any production write. After it passes, register the production MCP server under the single `taskhub` name. If an older local `taskhub` entry exists, remove its registration first; this does not delete its local task file:

```powershell
codex mcp remove taskhub
codex mcp add taskhub --env TASKHUB_STORAGE=drive --env "TASKHUB_DRIVE_FILE_ID=$env:TASKHUB_DRIVE_FILE_ID" --env TASKHUB_DRIVE_ACCOUNT=personal --env "TASKHUB_DRIVE_CREDENTIALS_FILE=$env:TASKHUB_DRIVE_CREDENTIALS_FILE" --env "TASKHUB_DRIVE_STATE_FILE=$env:TASKHUB_DRIVE_STATE_FILE" --env "TASKHUB_DRIVE_BACKUP_DIR=$env:TASKHUB_DRIVE_BACKUP_DIR" -- node "$PWD\integrations\codex\server.js"
codex mcp get taskhub
```

Open a fresh Codex chat, then ask TaskHub to list tasks. If the new tool is unavailable, restart Codex and try again. Existing chats may still hold their earlier tool connections; use a fresh chat before making a production write. Do not create a production task merely to test registration. Use explicit requests for any later task creation, update, or completion.

## Write behavior and limits

Every operation reads the Drive file and validates its task document. Before each changed write, TaskHub saves a validated local copy of the previous document, syncs that backup to disk, then checks the Drive file's `version` again. A mismatch returns `DRIVE_CHANGED` and skips upload. A metadata change can advance Drive `version` even if task content is unchanged. The second check is not an atomic precondition: a truly simultaneous write after the check can still be lost. Multiple server processes also have no shared cloud lock.

Before the first version 3 write to an existing version 2 Drive file, update all TaskHub installations that access that file. Older installations reject version 3. The pre-write backup preserves the validated original version 2 document for manual recovery. Run migration checks with disposable data first; the production file was not migrated by the due-time automated tests.

Network failure or timeout during upload returns `OUTCOME_UNKNOWN`. The core reads the file again and checks the stable operation ID. If the operation is present with identical normalized arguments, it returns the saved result. If the result cannot be confirmed, it leaves the outcome unknown. Retry only with the same operation ID after rechecking; a new ID could duplicate a create. There is no offline queue or automatic merge.

Backups are stored per write, named with the Drive file ID and observed version, and are not automatically pruned. Plan retention based on available disk space. They contain private task data; protect the Windows account and backup directory. OAuth state contains access and refresh tokens and must never be copied into the repository or shared with task data. The earlier External OAuth app in Testing can require reauthorization after seven days; Google's [Personal mode](https://support.google.com/cloud/answer/15549945) avoids that testing limit for the account that created the app.

## Manual restore

1. Stop TaskHub Drive MCP processes on every computer and inspect the latest Drive file and local backups. Determine which backup contains the intended task state; do not assume the newest file is correct after an uncertain write.
2. Validate a chosen backup locally with `node integrations/drive/validate-backup.js "C:\absolute\path\to\backup.json"`. This prints only task count and store revision. Keep an additional copy of the current Drive file before replacing it.
3. In the Drive browser UI, select the **same** JSON file, choose **File information → Manage versions → Upload new version**, and upload the validated backup. This preserves the shared file ID. [Google Drive Help](https://support.google.com/drive/answer/2409045) documents this operation for non-Google files.
4. Restart one account's MCP server, run `list_tasks`, and verify the restored data before resuming writes on other computers. If authorization or Picker access was lost, reauthorize and select the file again.

Restoring an older backup can discard later valid changes. It is a deliberate manual recovery action, not an automatic response to corrupt data.

## Advanced: optional second Google account

The adapter also supports `TASKHUB_DRIVE_ACCOUNT=work`. To use a separate Google account, share the file with that account as Editor, add it as an OAuth test user when the app is in Testing, authorize that account into its own token slot, and select the file in Google Picker. Phase A verified this path on one computer. It is not needed for the primary single-Google-account setup.
