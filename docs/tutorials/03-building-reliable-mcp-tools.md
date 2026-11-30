# Chapter 3: Building Reliable MCP Tools: Revisions, Idempotency, and Recovery

Chapter 2 gave Codex four tools backed by a local JSON file. Now imagine two updates arriving close together, or a create succeeding while its reply gets lost. This chapter upgrades **the project you built in Chapter 2** to handle those cases. Copy the files below into that project; you do not need to inspect Git changes.

## Reader goal

Add task revisions, safe retries, a version 2 file, validation, structured errors, a local lock, and a backup. By the end, you should be able to explain what each protection catches and what remains unsafe across devices.

## Prerequisites

Use the disposable project from [Chapter 2](02-building-your-first-mcp-server.md), Node.js 20 or newer, and npm. Keep personal task data out of this exercise. Leave Chapter 2's `package.json` and folder layout in place. Codex is needed only if you also try natural-language calls.

## Why these changes matter

Suppose two callers read task revision 1. One saves an update, making revision 2. The other must see `CONFLICT` instead of overwriting it. Separately, if a create succeeds but the reply is lost, repeating the **same request with the same operation ID** should return the first task instead of creating a duplicate. A revision handles stale edits; an operation ID handles retries.

Make these changes in your Chapter 2 directory:

| File | Action |
| --- | --- |
| `packages/core/validation.js` | Add shared input and stored-file checks. |
| `packages/core/tasks.js` | Replace the Chapter 2 task core. |
| `packages/core/json-file-store.js` | Replace the Chapter 2 JSON adapter. |
| `integrations/codex/server.js` | Replace the Chapter 2 MCP adapter. |
| `tests/tasks.test.js` and `tests/mcp.test.js` | Update the tests for the new write arguments. |

## 1. Add shared validation

Create `packages/core/validation.js` with the following code. Chapter 2 checked inputs in the core and some arguments in the MCP schemas. This module makes the core responsible for application checks and also validates records read from disk. An invalid file must fail rather than appear to be an empty task list.

```javascript
export class TaskHubError extends Error {
  constructor(code, message, details = {}) { super(message); this.code = code; this.details = details; }
}
export function uuid(value, name) {
  if (typeof value !== 'string' || !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value))
    throw new TaskHubError('INVALID_INPUT', name + ' must be a UUID');
  return value.toLowerCase();
}
export function revision(value, name) {
  if (!Number.isSafeInteger(value) || value < 1) throw new TaskHubError('INVALID_INPUT', name + ' must be a positive integer');
  return value;
}
export function normalizeCreate(input) {
  only(input, ['title', 'notes', 'dueDate']);
  return { title: title(input.title), notes: notes(input.notes ?? ''), dueDate: dueDate(input.dueDate ?? null) };
}
export function normalizeUpdate(input) {
  only(input, ['title', 'notes', 'dueDate']);
  const out = {};
  if (Object.hasOwn(input, 'title')) out.title = title(input.title);
  if (Object.hasOwn(input, 'notes')) out.notes = notes(input.notes);
  if (Object.hasOwn(input, 'dueDate')) out.dueDate = dueDate(input.dueDate);
  if (!Object.keys(out).length) throw new TaskHubError('INVALID_INPUT', 'Provide at least one field to update');
  return out;
}
function only(value, names) {
  if (!value || typeof value !== 'object' || Object.keys(value).some(key => !names.includes(key)))
    throw new TaskHubError('INVALID_INPUT', 'Unsupported input field');
}
function title(value) {
  if (typeof value !== 'string' || !value.trim() || value.trim().length > 200)
    throw new TaskHubError('INVALID_INPUT', 'title must be 1 to 200 characters');
  return value.trim();
}
function notes(value) {
  if (typeof value !== 'string' || value.length > 10000)
    throw new TaskHubError('INVALID_INPUT', 'notes must be at most 10000 characters');
  return value;
}
function dueDate(value) {
  if (value === null) return null;
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value) ||
      Number.isNaN(Date.parse(value + 'T00:00:00Z')) ||
      new Date(value + 'T00:00:00Z').toISOString().slice(0, 10) !== value)
    throw new TaskHubError('INVALID_INPUT', 'dueDate must be a real YYYY-MM-DD date or null');
  return value;
}
export function validateDocument(data) {
  if (!data || typeof data !== 'object' || !Array.isArray(data.tasks))
    throw new TaskHubError('DATA_CORRUPT', 'Task data is invalid');
  if (data.version !== 1 && data.version !== 2)
    throw new TaskHubError('UNSUPPORTED_VERSION', 'Unsupported task data version');
  const ids = new Set();
  const tasks = data.tasks.map(task => {
    try {
      const id = uuid(task.id, 'id');
      if (id[14] !== '4') throw new Error('task ID must be UUID v4');
      if (ids.has(id)) throw new Error('duplicate ID');
      ids.add(id);
      const fields = normalizeCreate({ title: task.title, notes: task.notes, dueDate: task.dueDate });
      if (fields.title !== task.title || fields.notes !== task.notes ||
          (task.status !== 'open' && task.status !== 'completed')) throw new Error('invalid task');
      for (const stamp of [task.createdAt, task.updatedAt])
        if (typeof stamp !== 'string' || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/.test(stamp) ||
            Number.isNaN(Date.parse(stamp))) throw new Error('invalid timestamp');
      if (data.version === 2) revision(task.revision, 'revision');
      return { ...task, revision: data.version === 1 ? 1 : task.revision };
    } catch { throw new TaskHubError('DATA_CORRUPT', 'Task data contains an invalid record'); }
  });
  if (data.version === 2 && (!Number.isSafeInteger(data.storeRevision) || data.storeRevision < 0 ||
      !data.operations || typeof data.operations !== 'object' || Array.isArray(data.operations)))
    throw new TaskHubError('DATA_CORRUPT', 'Task data metadata is invalid');
  if (data.version === 2) {
    for (const [key, entry] of Object.entries(data.operations)) {
      try {
        uuid(key, 'operationId');
        if (!entry || typeof entry.signature !== 'string' || !entry.result ||
            typeof entry.result !== 'object' || !ids.has(entry.result.id)) throw new Error('operation');
        normalizeCreate({ title: entry.result.title, notes: entry.result.notes, dueDate: entry.result.dueDate });
        revision(entry.result.revision, 'result revision');
        if (entry.result.status !== 'open' && entry.result.status !== 'completed') throw new Error('result status');
      } catch { throw new TaskHubError('DATA_CORRUPT', 'Task data contains an invalid operation record'); }
    }
  }
  return { version: 2, storeRevision: data.version === 1 ? 0 : data.storeRevision,
    tasks, operations: data.version === 1 ? {} : data.operations };
}
```

`normalizeCreate` and `normalizeUpdate` reject bad task fields. `validateDocument` checks both version 1 and version 2 files. It converts a valid version 1 file to version 2 **in memory**; merely reading it does not change the file on disk. The stored operation ledger is checked too.

## 2. Replace the task core

Replace `packages/core/tasks.js` from Chapter 2 with this file:

```javascript
import { randomUUID } from 'node:crypto';
import { TaskHubError, normalizeCreate, normalizeUpdate, uuid, revision } from './validation.js';

export class TaskHub {
  constructor(store, { now = () => new Date().toISOString(), id = randomUUID } = {}) {
    this.store = store;
    this.now = now;
    this.id = id;
  }
  async list() { return (await this.store.read()).tasks; }
  async create({ operationId, ...input }) {
    operationId = uuid(operationId, 'operationId');
    const args = normalizeCreate(input);
    return this.write(operationId, 'create', args, doc => {
      const stamp = this.now();
      const task = { id: this.id(), ...args, status: 'open', revision: 1, createdAt: stamp, updatedAt: stamp };
      doc.tasks.push(task);
      return task;
    });
  }
  async update({ operationId, id, expectedRevision, ...input }) {
    operationId = uuid(operationId, 'operationId'); id = uuid(id, 'id'); revision(expectedRevision, 'expectedRevision');
    const changes = normalizeUpdate(input);
    const args = { id, expectedRevision, ...changes };
    return this.write(operationId, 'update', args, doc => {
      const index = findTask(doc, id, expectedRevision);
      const task = { ...doc.tasks[index], ...changes, revision: doc.tasks[index].revision + 1, updatedAt: this.now() };
      doc.tasks[index] = task;
      return task;
    });
  }
  async complete({ operationId, id, expectedRevision, ...extra }) {
    if (Object.keys(extra).length) throw new TaskHubError('INVALID_INPUT', 'Unsupported input field');
    operationId = uuid(operationId, 'operationId'); id = uuid(id, 'id'); revision(expectedRevision, 'expectedRevision');
    const args = { id, expectedRevision };
    return this.write(operationId, 'complete', args, doc => {
      const index = findTask(doc, id, expectedRevision);
      const current = doc.tasks[index];
      const task = current.status === 'completed' ? current :
        { ...current, status: 'completed', revision: current.revision + 1, updatedAt: this.now() };
      doc.tasks[index] = task;
      return task;
    });
  }
  async write(operationId, kind, args, apply) {
    const signature = JSON.stringify({ kind, args });
    try {
      return await this.store.transact(doc => {
        const prior = doc.operations[operationId];
        if (prior) {
          if (prior.signature !== signature) throw new TaskHubError('OPERATION_ID_REUSED', 'Operation ID was used with different arguments');
          return { changed: false, result: prior.result };
        }
        const result = apply(doc);
        doc.storeRevision++;
        doc.operations[operationId] = { signature, result };
        return { changed: true, result };
      });
    } catch (error) {
      if (error.code !== 'OUTCOME_UNKNOWN') throw error;
      try {
        const prior = (await this.store.read()).operations[operationId];
        if (prior?.signature === signature) return prior.result;
      } catch { /* preserve uncertain outcome */ }
      throw error;
    }
  }
}
function findTask(doc, id, expectedRevision) {
  const index = doc.tasks.findIndex(task => task.id === id);
  if (index < 0) throw new TaskHubError('NOT_FOUND', 'Task not found');
  const current = doc.tasks[index];
  if (current.revision !== expectedRevision) throw new TaskHubError('CONFLICT', 'Task changed since it was read', { current });
  return index;
}
```

A new task starts at `revision: 1`. `update` and `complete` require `expectedRevision`; if the saved revision differs, `findTask` returns `CONFLICT` with the current task. Codex can obtain that revision by listing tasks, so the user need not supply it.

Every write also requires a UUID `operationId`. `TaskHub.write` records the operation's arguments and result in the same store transaction as the task change. Repeating the same operation ID and arguments returns the saved result. Reusing the ID for different arguments returns `OPERATION_ID_REUSED`. If a save outcome is uncertain, the core reads the ledger to see whether it landed. Keep the same ID for any retry of that request.

## 3. Replace the JSON adapter

Replace `packages/core/json-file-store.js` from Chapter 2 with this file:

```javascript
import { copyFile, mkdir, open, readFile, rename, rm } from 'node:fs/promises';
import { dirname } from 'node:path';
import { randomUUID } from 'node:crypto';
import { TaskHubError, validateDocument } from './validation.js';

export class JsonFileStore {
  constructor(path) { this.path = path; this.pending = Promise.resolve(); }

  async read() {
    try {
      return validateDocument(JSON.parse(await readFile(this.path, 'utf8')));
    } catch (error) {
      if (error.code === 'ENOENT') {
        try {
          await readFile(this.path + '.bak');
          throw new TaskHubError('RECOVERY_REQUIRED', 'Primary task data is missing; inspect the backup before recovery');
        } catch (backupError) {
          if (backupError.code !== 'ENOENT') throw backupError;
        }
        return { version: 2, storeRevision: 0, tasks: [], operations: {} };
      }
      if (error instanceof SyntaxError) throw new TaskHubError('DATA_CORRUPT', 'Task data is not valid JSON; inspect the backup before recovery');
      throw error;
    }
  }

  async transact(transform) {
    const run = this.pending.then(async () => {
      await mkdir(dirname(this.path), { recursive: true });
      const lockPath = this.path + '.lock';
      let lock;
      try { lock = await open(lockPath, 'wx', 0o600); }
      catch (error) {
        if (error.code === 'EEXIST') throw new TaskHubError('STORE_LOCKED', 'Task data is in use; retry later or inspect the stale lock');
        throw error;
      }
      try {
        const document = await this.read();
        const { changed, result } = transform(document);
        if (!changed) return result;
        const temporary = this.path + '.' + randomUUID() + '.tmp';
        try {
          const file = await open(temporary, 'wx', 0o600);
          try {
            await file.writeFile(JSON.stringify(document, null, 2) + '\n');
            await file.sync();
          } finally { await file.close(); }
          // Never back up invalid data or replace an unreadable primary.
          let hasPrimary = true;
          try { await readFile(this.path); } catch (error) {
            if (error.code === 'ENOENT') hasPrimary = false;
            else throw error;
          }
          if (hasPrimary) {
            const backupTemp = this.path + '.' + randomUUID() + '.backup.tmp';
            try {
              await copyFile(this.path, backupTemp);
              await replaceWithRetry(backupTemp, this.path + '.bak');
            } finally { await rm(backupTemp, { force: true }); }
          }
          try { await replaceWithRetry(temporary, this.path); }
          catch { throw new TaskHubError('OUTCOME_UNKNOWN', 'Could not confirm whether task data was saved; retry with the same operation ID'); }
          return result;
        } finally { await rm(temporary, { force: true }); }
      } finally {
        await lock.close();
        await rm(lockPath, { force: true });
      }
    });
    this.pending = run.catch(() => {});
    return run;
  }

  async readBackup() {
    try { return validateDocument(JSON.parse(await readFile(this.path + '.bak', 'utf8'))); }
    catch (error) {
      if (error.code === 'ENOENT') throw new TaskHubError('BACKUP_NOT_FOUND', 'No task data backup exists');
      if (error instanceof SyntaxError) throw new TaskHubError('DATA_CORRUPT', 'Task data backup is not valid JSON');
      throw error;
    }
  }
}

async function replaceWithRetry(source, destination) {
  for (let attempt = 0; ; attempt++) {
    try { return await rename(source, destination); }
    catch (error) {
      if (error.code !== 'EPERM' || attempt === 5) throw error;
      await new Promise(resolve => setTimeout(resolve, 25 * (attempt + 1)));
    }
  }
}
```

The Chapter 2 store returned only a task array and wrote `{ "version": 1, "tasks": [...] }`. The new `read()` returns a validated document with `version`, `storeRevision`, `tasks`, and `operations`. The first successful write to an old version 1 file saves version 2 and keeps the old file as `.bak`. A failed validation or conflict does not migrate it.

`transact()` queues calls within the process and creates an exclusive `.lock` file so another cooperating local process cannot write at the same time. It syncs a temporary file, saves the previous valid primary as `.bak`, then replaces the primary. A corrupt primary produces `DATA_CORRUPT`. If the primary is missing but a backup exists, `RECOVERY_REQUIRED` stops the store from silently starting over. `readBackup()` lets you inspect the backup; restoration is manual.

## 4. Replace the MCP adapter

Replace `integrations/codex/server.js` from Chapter 2 with this file:

```javascript
import { resolve } from 'node:path';
import { McpServer } from '@modelcontextprotocol/server';
import { serveStdio } from '@modelcontextprotocol/server/stdio';
import * as z from 'zod/v4';
import { TaskHub } from '../../packages/core/tasks.js';
import { JsonFileStore } from '../../packages/core/json-file-store.js';
import { TaskHubError } from '../../packages/core/validation.js';

const dataFile = resolve(process.env.TASKHUB_DATA_FILE ?? '.taskhub/tasks.json');
const tasks = new TaskHub(new JsonFileStore(dataFile));
// Core validation owns application errors so all tool calls share one response shape.
const operationId = z.unknown().describe('UUID, stable across retries of this write');
const taskId = z.unknown().describe('Task UUID from list_tasks');
const expectedRevision = z.unknown().describe('Current positive integer revision from list_tasks');
const title = z.unknown().describe('Nonempty title, at most 200 characters');
const notes = z.unknown().describe('Text, at most 10000 characters');
const dueDate = z.unknown().describe('Real YYYY-MM-DD date or null');

function response(body, isError = false) {
  return { isError, content: [{ type: 'text', text: JSON.stringify(body) }], structuredContent: body };
}
function handler(operation) {
  return async input => {
    try { return response({ ok: true, data: await operation(input) }); }
    catch (error) {
      const safe = error instanceof TaskHubError ? error :
        new TaskHubError('STORAGE_ERROR', 'Task operation failed');
      return response({ ok: false, error: { code: safe.code, message: safe.message, ...safe.details } }, true);
    }
  };
}
serveStdio(() => {
  const server = new McpServer({ name: 'taskhub', version: '0.2.0',
    instructions: 'Only create tasks on explicit user request. Never save examples or hypothetical tasks. Before update or complete, list tasks to obtain the current revision; the user need not provide it. Use a fresh UUID operationId for each new write and reuse it unchanged for retries. On CONFLICT, explain the current state and ask before retrying. A due date never schedules an event.' });
  server.registerTool('list_tasks', {
    description: 'List saved TaskHub tasks, including their current revisions. Read only.',
    inputSchema: z.object({})
  }, handler(() => tasks.list()));
  server.registerTool('create_task', {
    description: 'Create a task ONLY on explicit user request. Never create examples. Generate a UUID operationId once per requested write and reuse it on retries.',
    inputSchema: z.object({ operationId, title, notes: notes.optional(), dueDate: dueDate.optional() }).passthrough()
  }, handler(input => tasks.create(input)));
  server.registerTool('update_task', {
    description: 'Update a task after an explicit request. First list tasks to obtain expectedRevision. Generate a UUID operationId once and reuse it on retries. On conflict, do not overwrite.',
    inputSchema: z.object({ operationId, id: taskId, expectedRevision, title: title.optional(),
      notes: notes.optional(), dueDate: dueDate.optional() }).passthrough()
  }, handler(input => tasks.update(input)));
  server.registerTool('complete_task', {
    description: 'Complete a task after an explicit request. First list tasks to obtain expectedRevision. Generate a UUID operationId once and reuse it on retries. On conflict, do not overwrite.',
    inputSchema: z.object({ operationId, id: taskId, expectedRevision }).passthrough()
  }, handler(input => tasks.complete(input)));
  return server;
});
```

The four tool names stay the same. Each write now carries `operationId`; update and complete also carry `expectedRevision`. The server tells Codex to list before editing and to reuse an operation ID on retry. Those descriptions guide natural-language behavior; they do not prove that the user authorized a write.

The handler returns `{ ok: true, data }` on success. For an application failure it returns `{ ok: false, error: { code, message, ...details } }`, both as JSON text and `structuredContent`, with `isError: true` for failures. Unexpected exceptions become `STORAGE_ERROR` without exposing an internal stack trace. These are TaskHub application codes, not MCP protocol error codes. SDK input rejection before the handler may have a different response shape.

## 5. Update and run the tests

Chapter 2's tests call the write methods without operation IDs, so they will fail against the new core. Replace `tests/tasks.test.js` with the [Milestone 2 task tests](https://github.com/stacybro/Extending-Codex/blob/1ee220cfa814ed8c0bb3c25927f1e367aaa0830f/tests/tasks.test.js) and `tests/mcp.test.js` with the [Milestone 2 MCP tests](https://github.com/stacybro/Extending-Codex/blob/1ee220cfa814ed8c0bb3c25927f1e367aaa0830f/tests/mcp.test.js). The test files use disposable data under the ignored `.taskhub/test` directory. They check conflicts, same-ID retries, migration, invalid data, lock and backup failures, uncertain outcomes, and MCP calls across server restarts.

From the Chapter 2 project directory, run:

```text
npm test
node --check integrations/codex/server.js
```

With the complete files above and the updated tests, expect **10 passing tests and 0 failures**. For a quick mental check, these two calls should create only one task:

```javascript
const operationId = randomUUID();
const first = await hub.create({ operationId, title: 'Review tutorial' });
const retry = await hub.create({ operationId, title: 'Review tutorial' });
// retry.id === first.id
```

`randomUUID` comes from `node:crypto`; `hub` is a `TaskHub` using a disposable store, as in the test fixture. A new operation ID would mean a new create request.

## Limitations

The `.lock` file only coordinates cooperating processes using the same local path. It cannot protect writes from another computer. A crash can leave a stale lock; inspect the process and files before removing it. The `.bak` file is another copy of private task data, so keep it and the primary file out of Git. The operation ledger grows with every distinct write; Milestone 2 does not prune it.

Revisions and operation IDs do not establish user identity or prove explicit intent. The local MCP server does not authenticate users. A due date still does not authorize a Calendar event. [Chapter 5](05-integrating-google-drive.md) adds a Drive adapter but does not verify safe simultaneous writes across devices.

## Next steps

[Chapter 4](04-choosing-cloud-storage.md) explains the choice of Google Drive and how OAuth fits the architecture.

## Verified Against

- Chapter 2 source: Milestone 1 `29a1fea36a45b352b136413c9eae3fbf58d9be6c`.

- Complete implementation files and test links above: [Milestone 2 `1ee220cfa814ed8c0bb3c25927f1e367aaa0830f`](https://github.com/stacybro/Extending-Codex/commit/1ee220cfa814ed8c0bb3c25927f1e367aaa0830f). The [development journal](../development-journal.md#2026-11-07--reliable-local-write-contract-verified-locally) records 10 passing tests and a local Codex check at that milestone.

- The milestone checks did not establish cloud or cross-device behavior. The test for an existing local lock did not run two writer processes simultaneously.
