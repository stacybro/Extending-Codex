# Register the tracked board against the same Drive store as the existing TaskHub server.
$ErrorActionPreference = 'Stop'
$servers = @(codex mcp list --json | ConvertFrom-Json)
$taskhub = $servers | Where-Object { $_.name -eq 'taskhub' } | Select-Object -First 1
if (-not $taskhub -or $taskhub.transport.env.TASKHUB_STORAGE -ne 'drive') {
  throw 'Register the production TaskHub Drive MCP server first.'
}
$required = @('TASKHUB_STORAGE', 'TASKHUB_DRIVE_FILE_ID', 'TASKHUB_DRIVE_ACCOUNT',
  'TASKHUB_DRIVE_CREDENTIALS_FILE', 'TASKHUB_DRIVE_STATE_FILE', 'TASKHUB_DRIVE_BACKUP_DIR')
foreach ($name in $required) {
  if (-not $taskhub.transport.env.$name) { throw "TaskHub is missing $name" }
}
$boardPath = (Resolve-Path (Join-Path $PSScriptRoot 'server.js')).Path
$existing = $servers | Where-Object { $_.name -eq 'taskhub_board' }
if ($existing) { codex mcp remove taskhub_board | Out-Null; if ($LASTEXITCODE -ne 0) { throw 'Could not remove old board registration' } }
$arguments = @('mcp', 'add', 'taskhub_board')
foreach ($name in $required) { $arguments += @('--env', "${name}=$($taskhub.transport.env.$name)") }
$arguments += @('--', 'node', $boardPath)
& codex @arguments | Out-Null
if ($LASTEXITCODE -ne 0) { throw 'Could not register TaskHub Board' }
Write-Output 'TaskHub Board registered from tracked source. Open a new Codex chat to load its tools.'
