// Codex board UI. Task behavior remains in packages/core.
import { McpServer } from '@modelcontextprotocol/server';
import { serveStdio } from '@modelcontextprotocol/server/stdio';
import { readFileSync } from 'node:fs';
import { isAbsolute, resolve, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { TaskHub } from '../../packages/core/tasks.js';
import { JsonFileStore } from '../../packages/core/json-file-store.js';
import { DriveStore } from '../../packages/core/drive-store.js';
import { DriveTokenProvider } from '../../integrations/drive/token-provider.js';
import { TaskHubError } from '../../packages/core/validation.js';
import * as z from 'zod/v4';

const mode = process.env.TASKHUB_STORAGE;
if (!['local', 'drive'].includes(mode)) {
  throw new TaskHubError('INVALID_CONFIG', 'TaskHub Board requires TASKHUB_STORAGE=local or drive');
}
const repositoryRoot = fileURLToPath(new URL('../../', import.meta.url));
const localFile = process.env.TASKHUB_DATA_FILE;
let store;
if (mode === 'local') {
  if (!localFile) throw new TaskHubError('INVALID_CONFIG', 'TASKHUB_DATA_FILE is required in local mode');
  store = new JsonFileStore(resolve(localFile));
} else {
  const fileId = process.env.TASKHUB_DRIVE_FILE_ID;
  const account = process.env.TASKHUB_DRIVE_ACCOUNT;
  const credentialsFile = process.env.TASKHUB_DRIVE_CREDENTIALS_FILE;
  const stateFile = process.env.TASKHUB_DRIVE_STATE_FILE;
  const backupDir = process.env.TASKHUB_DRIVE_BACKUP_DIR;
  if (!fileId || !['personal', 'work'].includes(account) ||
      ![credentialsFile, stateFile, backupDir].every(path => path && isAbsolute(path))) {
    throw new TaskHubError('INVALID_CONFIG', 'TaskHub Board Drive settings are incomplete');
  }
  for (const path of [credentialsFile, stateFile, backupDir]) {
    const inside = relative(repositoryRoot, path);
    if (inside !== '..' && !inside.startsWith('..' + sep) && !isAbsolute(inside))
      throw new TaskHubError('INVALID_CONFIG', 'Drive credentials, tokens, and backups must be outside the repository');
  }
  store = new DriveStore({ fileId, backupDir,
    tokenProvider: new DriveTokenProvider({ credentialsFile, stateFile, account }) });
}
const tasks = new TaskHub(store);

const uri = 'ui://taskhub/board-v7.html';
const component = readFileSync(new URL('./widget.bundle.js', import.meta.url), 'utf8');
const html = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>TaskHub</title></head>
<body><main class="app-shell"><header class="app-header"><div class="logo"><svg class="logo-icon" viewBox="0 0 32 32" aria-hidden="true"><rect x="2" y="2" width="28" height="28" rx="8" fill="#285a51"/><path d="m8 11.5 2.2 2.2 3.8-4" fill="none" stroke="#fff" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/><path d="M18 11.5h6M8 21h16" fill="none" stroke="#d9924c" stroke-width="2" stroke-linecap="round"/></svg>TaskHub</div><div class="header-actions"><span id="status" role="status">Connecting…</span><button id="refresh" type="button" aria-label="Refresh tasks" title="Refresh tasks">↻</button><span id="open-count" class="count" aria-label="Open task count">0</span></div></header>
<div class="workspace"><aside class="task-pane"><div id="items" class="task-list" aria-live="polite"></div><button id="add-task" class="add-button" type="button"><span>＋</span> Add task</button><button id="history" class="history-button" type="button">Task History <span id="completed-count">0</span></button></aside>
<article id="detail" class="detail-pane"></article></div></main>
<script type="module">${component}</script></body></html>`;

serveStdio(() => {
  const server = new McpServer({ name: 'taskhub-board', version: '0.3.0',
    instructions: 'Show TaskHub tasks in Codex. Create or change tasks only after an explicit user action in the board. Never save examples or hypothetical tasks.' });
  server.registerResource('task-board', uri, { mimeType: 'text/html;profile=mcp-app' },
    async () => ({ contents: [{ uri, mimeType: 'text/html;profile=mcp-app', text: html }] }));
  server.registerTool('show_task_board', {
    description: 'Open the TaskHub Board in Codex.',
    inputSchema: {},
    _meta: { ui: { resourceUri: uri }, 'openai/ui': { entrypoints: [{ type: 'global' }, { type: 'thread' }] } }
  }, async () => ({ content: [{ type: 'text', text: 'TaskHub Board opened.' }] }));
  server.registerTool('board_tasks', {
    description: 'Read the current TaskHub tasks for the board. Does not change tasks.',
    inputSchema: {}
  }, async () => {
    try {
      const data = await tasks.list();
      const body = { ok: true, data };
      return { structuredContent: body, content: [{ type: 'text', text: JSON.stringify(body) }] };
    } catch (error) {
      const safe = error instanceof TaskHubError ? error :
        new TaskHubError('STORAGE_ERROR', 'Could not read TaskHub tasks');
      const body = { ok: false, error: { code: safe.code, message: safe.message } };
      return { isError: true, structuredContent: body,
        content: [{ type: 'text', text: JSON.stringify(body) }] };
    }
  });
  server.registerTool('board_create_task', {
    description: 'Create a task only when the user submits the board form. Never create examples or hypothetical tasks.',
    inputSchema: z.object({ operationId: z.unknown(), title: z.unknown(), notes: z.unknown().optional(), dueDate: z.unknown().optional(), dueTime: z.unknown().optional() }).strict()
  }, async input => {
    try {
      const data = await tasks.create(input);
      const body = { ok: true, data };
      return { structuredContent: body, content: [{ type: 'text', text: JSON.stringify(body) }] };
    } catch (error) {
      const safe = error instanceof TaskHubError ? error : new TaskHubError('STORAGE_ERROR', 'Could not create the task');
      const body = { ok: false, error: { code: safe.code, message: safe.message, ...safe.details } };
      return { isError: true, structuredContent: body, content: [{ type: 'text', text: JSON.stringify(body) }] };
    }
  });
  server.registerTool('board_update_task', {
    description: 'Update a task only when the user submits the board edit form. Requires the displayed task revision and stable operation ID.',
    inputSchema: z.object({ operationId: z.unknown(), id: z.unknown(), expectedRevision: z.unknown(), title: z.unknown(), notes: z.unknown(), dueDate: z.unknown(), dueTime: z.unknown().optional() }).strict()
  }, async input => {
    try {
      const data = await tasks.update(input);
      const body = { ok: true, data };
      return { structuredContent: body, content: [{ type: 'text', text: JSON.stringify(body) }] };
    } catch (error) {
      const safe = error instanceof TaskHubError ? error : new TaskHubError('STORAGE_ERROR', 'Could not update the task');
      const body = { ok: false, error: { code: safe.code, message: safe.message, ...safe.details } };
      return { isError: true, structuredContent: body, content: [{ type: 'text', text: JSON.stringify(body) }] };
    }
  });
  server.registerTool('board_complete_task', {
    description: 'Complete a task only after the user clicks its circle in the board. Requires task ID, current revision, and a stable operation ID.',
    inputSchema: z.object({ operationId: z.unknown(), id: z.unknown(), expectedRevision: z.unknown() }).strict()
  }, async input => {
    try {
      const data = await tasks.complete(input);
      const body = { ok: true, data };
      return { structuredContent: body, content: [{ type: 'text', text: JSON.stringify(body) }] };
    } catch (error) {
      const safe = error instanceof TaskHubError ? error :
        new TaskHubError('STORAGE_ERROR', 'Could not complete the task');
      const body = { ok: false, error: { code: safe.code, message: safe.message, ...safe.details } };
      return { isError: true, structuredContent: body,
        content: [{ type: 'text', text: JSON.stringify(body) }] };
    }
  });
  server.registerTool('board_reopen_task', {
    description: 'Reopen a completed task only after the user clicks its filled circle in the board. Requires task ID, current revision, and a stable operation ID.',
    inputSchema: z.object({ operationId: z.unknown(), id: z.unknown(), expectedRevision: z.unknown() }).strict()
  }, async input => {
    try {
      const data = await tasks.reopen(input);
      const body = { ok: true, data };
      return { structuredContent: body, content: [{ type: 'text', text: JSON.stringify(body) }] };
    } catch (error) {
      const safe = error instanceof TaskHubError ? error :
        new TaskHubError('STORAGE_ERROR', 'Could not reopen the task');
      const body = { ok: false, error: { code: safe.code, message: safe.message, ...safe.details } };
      return { isError: true, structuredContent: body,
        content: [{ type: 'text', text: JSON.stringify(body) }] };
    }
  });
  return server;
});
