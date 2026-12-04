import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtemp, readFile, writeFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { randomUUID } from 'node:crypto';

test('production preparation migrates valid v1 data without touching source or overwriting output', async t => {
  const dir = await mkdtemp(join(tmpdir(), 'taskhub-production-'));
  t.after(() => rm(dir, { recursive: true, force: true }));
  const source = join(dir, 'source.json');
  const output = join(dir, 'output.json');
  const input = { version: 1, tasks: [{ id: randomUUID(), title: 'Existing task', notes: '',
    dueDate: null, status: 'open', createdAt: '2026-01-01T00:00:00.000Z', updatedAt: '2026-01-01T00:00:00.000Z' }] };
  await writeFile(source, JSON.stringify(input));
  const command = ['integrations/drive/prepare-production.js', source, output];
  assert.equal(spawnSync(process.execPath, command).status, 0);
  const prepared = JSON.parse(await readFile(output, 'utf8'));
  assert.equal(prepared.version, 3);
  assert.equal(prepared.tasks[0].id, input.tasks[0].id);
  assert.equal(prepared.tasks[0].revision, 1);
  assert.deepEqual(JSON.parse(await readFile(source, 'utf8')), input);
  assert.notEqual(spawnSync(process.execPath, command).status, 0);
  assert.deepEqual(JSON.parse(await readFile(output, 'utf8')), prepared);
});

test('production preparation refuses corrupt source and creates no output', async t => {
  const dir = await mkdtemp(join(tmpdir(), 'taskhub-production-'));
  t.after(() => rm(dir, { recursive: true, force: true }));
  const source = join(dir, 'invalid.json');
  const output = join(dir, 'output.json');
  await writeFile(source, '{"version":2,"tasks":[]}');
  assert.notEqual(spawnSync(process.execPath, ['integrations/drive/prepare-production.js', source, output]).status, 0);
  await assert.rejects(readFile(output), { code: 'ENOENT' });
});
