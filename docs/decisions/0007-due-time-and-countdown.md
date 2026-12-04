# ADR 0007: Optional due time and Board countdown

**Status:** Implemented locally; production Drive migration and interactive Codex check pending.

## Decision

Keep `dueDate` as a calendar date and add optional `dueTime` in 24-hour `HH:mm` form. A time requires a date. Version 3 task records always include `dueTime`, with `null` for date-only or unscheduled tasks. Version 1 and 2 files are read into this shape without changing their bytes; the first successful write stores version 3. Clearing the date also clears the time.

Date-only tasks keep their previous calendar-day behavior: they become overdue the following day. Timed tasks become overdue when the local wall clock passes the stored date and time. The Board shows a compact days/hours badge and recalculates it once a minute while visible, without reading Drive. This work does not create Calendar events or notifications.

## Compatibility and limits

- Old operation signatures omit `dueTime`; normalization keeps that omission on retries. Migration preserves old ledger entries and their original results.
- Before the first Drive version 3 write, the adapter backs up the validated original version 2 document, then performs its existing best-effort Drive version check. Simultaneous writes remain a known race.
- Older TaskHub installations do not understand version 3. Update every installation before writing version 3 to the shared Drive file. Test migration with disposable data before production use.
- The time is interpreted using each computer's local clock. This simple model assumes the user's computers use the same local time setting; a different setting can change the displayed deadline.
