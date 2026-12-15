/**
 * Calendar-day keys ("YYYY-MM-DD") in the user's own time zone.
 *
 * Don't use `new Date().toISOString().slice(0, 10)` for "today": that is the UTC date, so in the
 * evening in the Americas (after 7 PM Eastern) it is already tomorrow, and entries land on the wrong day.
 */

/** The local calendar day of `d` (default: now), as YYYY-MM-DD. */
export function localDateKey(d: Date = new Date()): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

/** Move a YYYY-MM-DD key by whole days. Pure calendar math, independent of time zone and DST. */
export function shiftDateKey(key: string, deltaDays: number): string {
  const d = new Date(`${key}T12:00:00.000Z`);
  d.setUTCDate(d.getUTCDate() + deltaDays);
  return d.toISOString().slice(0, 10);
}

/** "Tue, Dec 15" for a YYYY-MM-DD key, the same day in every time zone. */
export function formatDateKey(key: string, opts: Intl.DateTimeFormatOptions = { weekday: 'short', month: 'short', day: 'numeric' }): string {
  return new Date(`${key}T12:00:00.000Z`).toLocaleDateString(undefined, { ...opts, timeZone: 'UTC' });
}

export function runDatesSelfTest(): string[] {
  const errors: string[] = [];
  // 8:30 PM on Dec 15 local time must still be Dec 15, whatever the machine's zone.
  if (localDateKey(new Date(2026, 11, 15, 20, 30)) !== '2026-12-15') errors.push('localDateKey evening');
  if (localDateKey(new Date(2026, 11, 15, 0, 5)) !== '2026-12-15') errors.push('localDateKey just after midnight');
  if (localDateKey(new Date(2026, 0, 5, 23, 59)) !== '2026-01-05') errors.push('localDateKey zero padding');
  if (shiftDateKey('2026-01-31', 1) !== '2026-02-01') errors.push('shiftDateKey month rollover');
  if (shiftDateKey('2026-03-08', 1) !== '2026-03-09') errors.push('shiftDateKey across DST start');
  if (shiftDateKey('2027-01-01', -1) !== '2026-12-31') errors.push('shiftDateKey year back');
  if (!formatDateKey('2026-12-15').includes('15')) errors.push('formatDateKey day');
  return errors;
}
