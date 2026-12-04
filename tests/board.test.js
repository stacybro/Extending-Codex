import test from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdir, mkdtemp, rm } from 'node:fs/promises';
import { join } from 'node:path';
import { randomUUID } from 'node:crypto';
import { JsonFileStore } from '../packages/core/json-file-store.js';
import { TaskHub } from '../packages/core/tasks.js';

test('board serves TaskUI-style UI and performs disposable CRUD and status writes safely', async t => {
  const root = join(process.cwd(), '.taskhub', 'test');
  await mkdir(root, { recursive: true });
  const dir = await mkdtemp(join(root, 'board-'));
  t.after(() => rm(dir, { recursive: true, force: true }));
  const file = join(dir, 'tasks.json');
  const task = await new TaskHub(new JsonFileStore(file)).create({ operationId: randomUUID(), title: 'Disposable board test' });
  const child = spawn(process.execPath, ['integrations/board/server.js'], {
    cwd: process.cwd(), env: { ...process.env, TASKHUB_STORAGE: 'local', TASKHUB_DATA_FILE: file },
    stdio: ['pipe', 'pipe', 'pipe']
  });
  t.after(() => child.kill());
  let buffer = '';
  let nextId = 1;
  const waiting = new Map();
  child.stdout.on('data', chunk => {
    buffer += chunk;
    for (let at; (at = buffer.indexOf('\n')) >= 0;) {
      const line = buffer.slice(0, at); buffer = buffer.slice(at + 1);
      if (!line) continue;
      const message = JSON.parse(line);
      const resolve = waiting.get(message.id);
      if (resolve) { waiting.delete(message.id); resolve(message); }
    }
  });
  async function request(method, params = {}) {
    const id = nextId++;
    const answer = new Promise((resolve, reject) => {
      const timeout = setTimeout(() => reject(new Error(`Board MCP timeout: ${method}`)), 5000);
      waiting.set(id, message => { clearTimeout(timeout); resolve(message); });
    });
    child.stdin.write(JSON.stringify({ jsonrpc: '2.0', id, method, params }) + '\n');
    return answer;
  }
  const init = await request('initialize', { protocolVersion: '2025-06-18', capabilities: {}, clientInfo: { name: 'board-test', version: '1' } });
  assert.ok(init.result, JSON.stringify(init));
  child.stdin.write(JSON.stringify({ jsonrpc: '2.0', method: 'notifications/initialized' }) + '\n');
  const tools = await request('tools/list');
  assert.deepEqual(tools.result.tools.map(tool => tool.name).sort(), ['board_complete_task', 'board_create_task', 'board_reopen_task', 'board_tasks', 'board_update_task', 'show_task_board']);
  const resource = await request('resources/read', { uri: 'ui://taskhub/board-v7.html' });
  const html = resource.result.contents[0].text;
  assert.match(html, /Complete/);
  assert.match(html, /Task History/);
  assert.match(html, /Add task/);
  assert.match(html, /class="header-actions"/);
  assert.match(html, /class="logo-icon"/);
  assert.match(html, /Current Tasks/);
  assert.match(html, /Due time/);
  assert.doesNotMatch(html, /My Tasks/);
  assert.doesNotMatch(html, /Stored in Google Drive/);
  const before = await request('tools/call', { name: 'board_tasks', arguments: {} });
  assert.equal(before.result.structuredContent.data[0].id, task.id);
  const createId = randomUUID();
  const createArgs = { operationId: createId, title: 'Second disposable task', notes: 'From board form', dueDate: '2026-12-03', dueTime: '09:15' };
  const created = await request('tools/call', { name: 'board_create_task', arguments: createArgs });
  assert.equal(created.result.structuredContent.data.title, createArgs.title);
  assert.equal(created.result.structuredContent.data.dueTime, '09:15');
  const createRetry = await request('tools/call', { name: 'board_create_task', arguments: createArgs });
  assert.deepEqual(createRetry.result.structuredContent.data, created.result.structuredContent.data);
  const updateArgs = { operationId: randomUUID(), id: created.result.structuredContent.data.id, expectedRevision: 1,
    title: 'Second task edited', notes: 'Edited in board', dueDate: '2026-12-04', dueTime: '16:45' };
  const updated = await request('tools/call', { name: 'board_update_task', arguments: updateArgs });
  assert.equal(updated.result.structuredContent.data.revision, 2);
  assert.equal(updated.result.structuredContent.data.dueDate, '2026-12-04');
  assert.equal(updated.result.structuredContent.data.dueTime, '16:45');
  const badUpdate = await request('tools/call', { name: 'board_update_task', arguments: { ...updateArgs, operationId: randomUUID(), expectedRevision: 1 } });
  assert.equal(badUpdate.result.structuredContent.error.code, 'CONFLICT');
  const invalidCreate = await request('tools/call', { name: 'board_create_task', arguments: { operationId: randomUUID(), title: '  ', notes: '', dueDate: null } });
  assert.equal(invalidCreate.result.structuredContent.error.code, 'INVALID_INPUT');
  const arguments_ = { operationId: randomUUID(), id: task.id, expectedRevision: 1 };
  const completed = await request('tools/call', { name: 'board_complete_task', arguments: arguments_ });
  assert.equal(completed.result.structuredContent.data.status, 'completed');
  assert.equal(completed.result.structuredContent.data.revision, 2);
  const repeated = await request('tools/call', { name: 'board_complete_task', arguments: arguments_ });
  assert.deepEqual(repeated.result.structuredContent.data, completed.result.structuredContent.data);
  const conflict = await request('tools/call', { name: 'board_complete_task', arguments: { ...arguments_, operationId: randomUUID() } });
  assert.equal(conflict.result.structuredContent.error.code, 'CONFLICT');
  const reopenArguments = { operationId: randomUUID(), id: task.id, expectedRevision: 2 };
  const reopened = await request('tools/call', { name: 'board_reopen_task', arguments: reopenArguments });
  assert.equal(reopened.result.structuredContent.data.status, 'open');
  assert.equal(reopened.result.structuredContent.data.revision, 3);
  const repeatedReopen = await request('tools/call', { name: 'board_reopen_task', arguments: reopenArguments });
  assert.deepEqual(repeatedReopen.result.structuredContent.data, reopened.result.structuredContent.data);
  const staleReopen = await request('tools/call', { name: 'board_reopen_task', arguments: { ...reopenArguments, operationId: randomUUID() } });
  assert.equal(staleReopen.result.structuredContent.error.code, 'CONFLICT');
  const after = await new TaskHub(new JsonFileStore(file)).list();
  assert.equal(after.find(item => item.id === task.id).status, 'open');
  assert.equal(after.find(item => item.id === task.id).revision, 3);
  assert.equal(after.find(item => item.id === created.result.structuredContent.data.id).title, 'Second task edited');
});
