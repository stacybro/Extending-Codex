# Install TaskHub

TaskHub runs inside Codex on each computer. Every computer connects to **one task file in your personal Google Drive**. You may use different Codex accounts, but you must authorize the **same personal Google account** for Drive.

## Which setup do you need?

**First computer:**

1. Use [Google's Personal-mode setup](https://support.google.com/cloud/answer/15544987) to create a project and **Desktop app** OAuth client. Download its JSON. In that same project, enable **Google Drive API** and **Google Picker API**, and add the `drive.file` scope.
2. Prepare an empty TaskHub file using the operating-system command below. Upload it to your personal Drive as a regular JSON file. Save its file ID privately.
3. Continue with the connection steps below.

**Every additional computer:** Reuse the **same Drive file ID** and securely copy the original Desktop OAuth client JSON. Skip Google Cloud setup, file preparation, and upload. Do not copy token files or backups; authorize this computer separately.

## Install the software on each computer

Install **Node.js 20+** and [Codex](https://learn.chatgpt.com/docs/codex/cli). Confirm `node --version` and `codex --version` work. If the desktop app did not provide the `codex` command, install its CLI. Open a terminal in the TaskHub source folder and run `npm ci`.

Use a TaskHub source version that contains the three scripts named above; older clones do not have the production setup commands. Keep OAuth files, local task data, tokens, and backups outside the source folder.

## Windows (PowerShell)

Set the local folder:

```powershell
$taskhubHome = Join-Path $env:LOCALAPPDATA 'TaskHub\production'
New-Item -ItemType Directory -Force -Path $taskhubHome | Out-Null
```

**First computer only:** Run `node integrations/drive/prepare-production.js empty (Join-Path $taskhubHome 'taskhub.json')`, then upload that file to Drive.

Save the OAuth client JSON as `$taskhubHome\oauth-client.json`. On **every computer**, run:

```powershell
$env:TASKHUB_DRIVE_FILE_ID = Read-Host 'Existing Drive file ID'
$env:TASKHUB_DRIVE_ACCOUNT = 'personal'
$env:TASKHUB_DRIVE_CREDENTIALS_FILE = Join-Path $taskhubHome 'oauth-client.json'
$env:TASKHUB_DRIVE_STATE_FILE = Join-Path $taskhubHome 'oauth-state.json'
$env:TASKHUB_DRIVE_BACKUP_DIR = Join-Path $taskhubHome 'backups'
node integrations/drive/authorize.js pick
node integrations/drive/check-production.js
```

Open the printed URL locally, sign in with your personal Google account, and select the existing TaskHub file. Continue only if the read-only check reports `"ok":true`. If `codex mcp list` shows an old `taskhub` entry, run `codex mcp remove taskhub`. Then register Drive:

```powershell
$taskhubNode = (Get-Command node).Source
$taskhubServer = Join-Path (Get-Location).Path 'integrations\codex\server.js'
codex mcp add taskhub --env TASKHUB_STORAGE=drive --env "TASKHUB_DRIVE_FILE_ID=$env:TASKHUB_DRIVE_FILE_ID" --env TASKHUB_DRIVE_ACCOUNT=personal --env "TASKHUB_DRIVE_CREDENTIALS_FILE=$env:TASKHUB_DRIVE_CREDENTIALS_FILE" --env "TASKHUB_DRIVE_STATE_FILE=$env:TASKHUB_DRIVE_STATE_FILE" --env "TASKHUB_DRIVE_BACKUP_DIR=$env:TASKHUB_DRIVE_BACKUP_DIR" -- $taskhubNode $taskhubServer
```

## macOS (Terminal)

Set the local folder:

```sh
taskhub_home="$HOME/Library/Application Support/TaskHub/production"
mkdir -p "$taskhub_home"
```

**First computer only:** Run `node integrations/drive/prepare-production.js empty "$taskhub_home/taskhub.json"`, then upload that file to Drive. Save the OAuth client JSON as `$taskhub_home/oauth-client.json`. Continue with **macOS and Linux: connect** below.

## Linux (terminal)

Set the local folder:

```sh
taskhub_home="${XDG_DATA_HOME:-$HOME/.local/share}/taskhub/production"
mkdir -p "$taskhub_home"
```

**First computer only:** Run `node integrations/drive/prepare-production.js empty "$taskhub_home/taskhub.json"`, then upload that file to Drive. Save the OAuth client JSON as `$taskhub_home/oauth-client.json`. Continue with **macOS and Linux: connect** below.

## macOS and Linux: connect

On **every computer**, after setting `taskhub_home` above:

```sh
printf 'Existing Drive file ID: '; IFS= read -r TASKHUB_DRIVE_FILE_ID
export TASKHUB_DRIVE_FILE_ID TASKHUB_DRIVE_ACCOUNT=personal
export TASKHUB_DRIVE_CREDENTIALS_FILE="$taskhub_home/oauth-client.json"
export TASKHUB_DRIVE_STATE_FILE="$taskhub_home/oauth-state.json"
export TASKHUB_DRIVE_BACKUP_DIR="$taskhub_home/backups"
chmod 600 "$TASKHUB_DRIVE_CREDENTIALS_FILE"
node integrations/drive/authorize.js pick
node integrations/drive/check-production.js
```

Open the printed URL locally, sign in with your personal Google account, and select the existing TaskHub file. Continue only if the read-only check reports `"ok":true`. If `codex mcp list` shows an old `taskhub` entry, run `codex mcp remove taskhub`. Then register Drive:

```sh
codex mcp add taskhub --env TASKHUB_STORAGE=drive --env "TASKHUB_DRIVE_FILE_ID=$TASKHUB_DRIVE_FILE_ID" --env TASKHUB_DRIVE_ACCOUNT=personal --env "TASKHUB_DRIVE_CREDENTIALS_FILE=$TASKHUB_DRIVE_CREDENTIALS_FILE" --env "TASKHUB_DRIVE_STATE_FILE=$TASKHUB_DRIVE_STATE_FILE" --env "TASKHUB_DRIVE_BACKUP_DIR=$TASKHUB_DRIVE_BACKUP_DIR" -- "$(command -v node)" "$PWD/integrations/codex/server.js"
```

## Check in Codex

Open a **new Codex chat** and ask: “Show my TaskHub tasks.” It should list the tasks in the shared Drive file without creating anything. If TaskHub is missing, restart Codex and open another new chat. Keep the file ID and OAuth URL out of chat.

TaskHub makes a local backup before each changed write and checks the Drive version, but simultaneous edits on two computers can still lose an update. For recovery and troubleshooting, see [Drive storage and recovery](architecture/google-drive-storage.md). macOS, Linux, and second-computer installation have not yet been tested.
