import test from 'node:test';
import assert from 'node:assert/strict';
import { dueDisplay } from '../integrations/board/due-display.js';

test('date-only deadlines keep calendar-day meaning', () => {
  const now = new Date(2026, 11, 2, 12, 0);
  assert.equal(dueDisplay({ dueDate: null, dueTime: null }, now), null);
  assert.deepEqual(dueDisplay({ dueDate: '2026-12-02', dueTime: null }, now), { overdue: false, label: 'Today' });
  assert.deepEqual(dueDisplay({ dueDate: '2026-12-04', dueTime: null }, now), { overdue: false, label: '2d left' });
  assert.deepEqual(dueDisplay({ dueDate: '2026-12-01', dueTime: null }, now), { overdue: true, label: '1d overdue' });
});

test('timed deadline badge changes across hour and day boundaries', () => {
  const task = { dueDate: '2026-12-02', dueTime: '12:00' };
  assert.deepEqual(dueDisplay(task, new Date(2026, 11, 2, 11, 1)), { overdue: false, label: '<1h left' });
  assert.deepEqual(dueDisplay(task, new Date(2026, 11, 2, 11, 0)), { overdue: false, label: '1h left' });
  assert.deepEqual(dueDisplay(task, new Date(2026, 11, 2, 12, 0)), { overdue: false, label: 'Due now' });
  assert.deepEqual(dueDisplay(task, new Date(2026, 11, 2, 12, 1)), { overdue: true, label: '<1h overdue' });
  assert.deepEqual(dueDisplay(task, new Date(2026, 11, 3, 12, 1)), { overdue: true, label: '2d overdue' });
});
