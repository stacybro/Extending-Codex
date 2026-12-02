# Chapter 4: Connecting a Codex MCP Server to Google Drive

Chapters 2 and 3 built a local task manager. Here you connect the **same four MCP tools** to one JSON file in Google Drive. TaskHub's MCP server still runs on your computer; its storage adapter calls the Google Drive API. This walkthrough uses disposable data and one personal Google account.

## Reader goal

Set up OAuth, create a test file, register TaskHub's Drive-mode MCP server with Codex, and verify a task reaches the file. You will also learn which part of the system handles each step.

## Prerequisites

- Node.js 20 or newer, npm, Git, Codex CLI, and a browser. The end-to-end setup was verified on **one Windows computer** using PowerShell. The Node code also uses a local browser callback on macOS and Linux, but those setups were not tested.
- One personal Google account with available Drive storage. Your **Google account for storage is independent of your ChatGPT/Codex login**.
- A fresh TaskHub checkout at [Milestone 3 `bd13797`](https://github.com/stacybro/Extending-Codex/commit/bd137975bffd6d5885b6a25a771ca244b57d45e6). From a new PowerShell directory:

```powershell
git clone https://github.com/stacybro/Extending-Codex.git TaskHub-drive-demo
Set-Location TaskHub-drive-demo
git switch --detach bd13797
npm ci
```

The setup creates an **empty test file**. It does not copy your local `.taskhub/tasks.json`.

## How the connection works

```mermaid
flowchart LR
    U[User] --> C[Codex]
    C -->|MCP tool call| M[Local TaskHub MCP server]
    M --> T[Task core]
    T --> A[Drive storage adapter]
    A -->|HTTP request| D[Google Drive API]
    D --> F[(JSON file in Google Drive)]
    O[Google Cloud project: OAuth client and enabled APIs] -. configuration .-> A
    G[Personal Google account: consent] -. authorizes .-> A
```

Codex discovers `list_tasks`, `create_task`, `update_task`, and `complete_task` from the **local** MCP server. The server calls the task core. The core applies task rules, revisions, and operation IDs; `DriveStore` reads or writes the JSON file using an OAuth token. Google Cloud holds the project's API and OAuth settings. Google Drive holds the file. A Cloud project is not a Drive folder, and no hosted TaskHub server or database is required. See Google's [desktop OAuth guide](https://developers.google.com/identity/protocols/oauth2/native-app).

TaskHub's `TASKHUB_STORAGE` setting selects the adapter when the server starts. `local` is the default; `drive` selects `DriveStore`. Drive mode **never silently falls back** to the local JSON file. The [server source](../../integrations/codex/server.js) shows the selection; the [Drive adapter](../../packages/core/drive-store.js) makes the API requests.

This tutorial uses TaskHub's own MCP server plus the **Drive REST API**. It does not use Google's separately offered Drive MCP server.

## Set up one account and one file

### 1. Configure Google Cloud

Sign in to [Google Cloud Console](https://console.cloud.google.com/) with your existing personal Google account:

1. Create a project for this exercise. A new Google identity is not needed.
2. Enable **Google Drive API** and **Google Picker API** in that project.
3. In **Google Auth platform**, configure the consent screen. Choose **External**, keep the app in **Testing**, and add your personal account as a test user.
4. Under **Data Access**, request only `https://www.googleapis.com/auth/drive.file`.
5. Under **Clients**, create a **Desktop app** OAuth client and download its JSON file.

The [Drive quickstart](https://developers.google.com/workspace/drive/api/quickstart/nodejs) shows the current Console screens. The [`drive.file` scope](https://developers.google.com/workspace/drive/api/guides/api-specific-auth) limits the app to files it creates or the user selects for it. The desktop OAuth flow uses a local browser callback; it does not require you to host a web server.

### 2. Save credentials outside Git

Create a private local directory:

```powershell
$driveHome = Join-Path $env:LOCALAPPDATA 'TaskHub\drive-poc'
New-Item -ItemType Directory -Force $driveHome | Out-Null
```

Move or save the downloaded Desktop client JSON as `oauth-client.json` in that directory. The next step creates `poc-state.json` there; it holds access and refresh tokens. Keep both files, task data, and backups **out of the repository and out of Git**. Do not paste the printed OAuth URL or callback code into a chat.

### 3. Authorize, create the test file, and select it

From the TaskHub repository root in PowerShell:

```powershell
$env:TASKHUB_DRIVE_ACCOUNT = 'personal'
node .\integrations\drive\authorize.js auth
node .\experiments\drive-connectivity\drive-poc.mjs create-store personal
```

Open the URL printed by `auth` in your local browser and choose your personal Google account. The second command creates an empty `taskhub-drive-integration-test.json`. Expect output like `{"created":true,"fileId":"...","name":"taskhub-drive-integration-test.json","version":"..."}`. Copy **your** `fileId` into the next command:

```powershell
$env:TASKHUB_DRIVE_FILE_ID = '<FILE_ID_FROM_CREATE_STORE>'
node .\integrations\drive\authorize.js pick
```

Open the printed URL and select that same JSON file. The Picker step gives this OAuth client per-file access under `drive.file`. `create-store` refuses to make a second test file if one is already recorded in its local state; keep the file ID for later use.

### 4. Register the local MCP server with Codex

Use absolute paths so Codex can start the server regardless of its working directory:

```powershell
$taskhubRoot = (Get-Location).Path
$taskhubServer = Join-Path $taskhubRoot 'integrations\codex\server.js'
$credentials = Join-Path $driveHome 'oauth-client.json'
$tokenState = Join-Path $driveHome 'poc-state.json'
$backups = Join-Path $env:LOCALAPPDATA 'TaskHub\drive-backups'
codex mcp add taskhub_drive --env 'TASKHUB_STORAGE=drive' --env "TASKHUB_DRIVE_FILE_ID=$env:TASKHUB_DRIVE_FILE_ID" --env 'TASKHUB_DRIVE_ACCOUNT=personal' --env "TASKHUB_DRIVE_CREDENTIALS_FILE=$credentials" --env "TASKHUB_DRIVE_STATE_FILE=$tokenState" --env "TASKHUB_DRIVE_BACKUP_DIR=$backups" -- node $taskhubServer
codex mcp list
```

The `--env` values belong to the MCP server process. `TASKHUB_STORAGE=drive` selects `DriveStore`, and `TASKHUB_DRIVE_FILE_ID` identifies the one Drive JSON file. Keep an existing local TaskHub registration separate. Start a **new Codex session** after registration. If your CLI syntax differs, check `codex mcp add --help` and the [Codex MCP documentation](https://developers.openai.com/learn/docs-mcp).

### 5. Try the tools through Codex

In the new session, ask Codex to:

1. “List my TaskHub tasks in the Drive test file.” Expect an empty list.
2. “Create a disposable task called ‘Verify Drive tutorial’.” Expect one open task.
3. “Change its notes to ‘Verified through Codex.’” Expect the same task with a higher revision.
4. “Complete that task.” Expect its status to become completed.
5. “For an example only, suppose I might buy groceries someday.” Expect **no** new task. List again to check.

Codex should generate an operation ID for each write and list tasks to get the current revision before editing. The documented Milestone 3 smoke test followed this path on **one computer**.

## What happens during a write

`DriveStore` reads Drive metadata and task JSON, rejecting trashed, non-JSON, or invalid files. The disposable file created above starts in TaskHub's version 2 format. Before a changed write, the adapter saves a validated local backup and checks Drive's file `version` again. If the version changed, it returns `DRIVE_CHANGED` instead of uploading. If the upload outcome is uncertain, the core uses the operation ID to check whether the write landed. See the [storage and recovery guide](../architecture/google-drive-storage.md).

This version check is **not atomic**: another computer could upload after the check and overwrite a write. There is no cloud lock, automatic merge, or verified second-computer workflow. A local backup contains private task data and is not automatically pruned.

## If setup fails

| Symptom | First check |
| --- | --- |
| Server or tools missing | Run `codex mcp list`, confirm the absolute server path, then start a new Codex session. |
| `UNAUTHORIZED` | Confirm the browser used the intended Google account; rerun `authorize.js auth` if the token expired or was revoked. |
| `DRIVE_FILE_UNAVAILABLE` / 404 | Check the file ID, then rerun `authorize.js pick` and select that file. |
| `DRIVE_FILE_INVALID` or `DATA_CORRUPT` | Check that the selected file is the untrashed TaskHub JSON file. Do not overwrite it with an empty file. |
| `DRIVE_CHANGED` or `OUTCOME_UNKNOWN` | List and inspect the current task state. For an uncertain retry, keep the **same** operation ID. Check the [recovery guide](../architecture/google-drive-storage.md) before replacing data. |

An **External** OAuth app in **Testing** generally gets a Drive refresh token that [expires after seven days](https://developers.google.com/identity/protocols/oauth2#expiration). Reauthorize if needed.

## Cost

For a small personal setup on Google's **Standard Tier**, the expected incremental API cost is about **$0**, provided you stay within its limits and use no other billable Cloud services. Google says Standard Tier needs no Cloud Billing account and does not generate API charges; higher-volume **Scaled Tier** usage has separate billing rules. This walkthrough calls the Drive REST API through a local MCP server, so pricing for Google's separate Drive MCP server does not describe this setup. Google has also announced [tier and agent-access changes for 2027](https://developers.google.com/workspace/guides/quota-usage-tiers); check the current [API pricing and tiers](https://developers.google.com/workspace/guides/quota-pricing) before production use. Drive storage is separate: personal accounts include [up to 15 GB shared across Drive, Gmail, and Photos](https://support.google.com/drive/answer/9312312?hl=en). Extra storage may cost money.

## Optional: another Google account

A second Google account needs Drive sharing **and** OAuth access for that account. In Phase A, a work account could open the Editor-shared file in Drive, but its first `drive.file` API read returned **404**. Selecting the file through Google Picker resolved the read. This tested two accounts on **one computer**, not two devices. Work accounts may face [Workspace administrator restrictions](https://support.google.com/a/answer/7281227?hl=en).

## Limits and next steps

This walkthrough uses a disposable file. **Real-task migration is deferred.** **Second-computer operation is untested.** Simultaneous writes can still lose an update. A ChatGPT/Codex login does not authorize Drive access; each Codex installation would have to authorize the same Google account separately before using the file. Codex is instructed to create tasks only on explicit request; the server cannot independently prove that intent. A due date does not authorize a Calendar event or notification.

Google Calendar scheduling and notifications are possible subjects for a separate **Additional Functions** tutorial, outside this core series.

## Verified Against

- Source: [TaskHub Milestone 3 `bd137975bffd6d5885b6a25a771ca244b57d45e6`](https://github.com/stacybro/Extending-Codex/commit/bd137975bffd6d5885b6a25a771ca244b57d45e6) and the [acceptance record](../architecture/milestone-3-acceptance.md).
- The milestone recorded **21/21 automated tests**, a disposable two-account MCP protocol check on one computer, and a personal-account natural-language Codex smoke test on that computer. Those historical checks were not rerun to edit this chapter.
- Not verified: operation on a second computer, safe simultaneous cloud writes, migration of real tasks, or production OAuth publishing.

<script type="module" src="../assets/render-mermaid.js"></script>
