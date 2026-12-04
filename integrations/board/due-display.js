// Date-only deadlines retain their old calendar-day meaning. Timed deadlines use local wall time.
export function dueDisplay(task, now = new Date()) {
  if (!task.dueDate) return null;
  const today = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
  if (!task.dueTime) {
    const days = Math.round((Date.parse(task.dueDate + 'T00:00:00Z') - Date.parse(today + 'T00:00:00Z')) / 86400000);
    return { overdue: days < 0, label: days < 0 ? `${-days}d overdue` : days === 0 ? 'Today' : `${days}d left` };
  }
  const deadline = new Date(`${task.dueDate}T${task.dueTime}:00`);
  const remaining = deadline.getTime() - now.getTime();
  if (Math.abs(remaining) < 60000) return { overdue: remaining < 0, label: 'Due now' };
  const magnitude = Math.abs(remaining);
  const amount = magnitude < 3600000 ? '<1h' : magnitude < 86400000 ? `${Math.ceil(magnitude / 3600000)}h` : `${Math.ceil(magnitude / 86400000)}d`;
  return { overdue: remaining < 0, label: `${amount} ${remaining < 0 ? 'overdue' : 'left'}` };
}
