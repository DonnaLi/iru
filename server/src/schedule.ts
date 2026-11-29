/**
 * "Your best time": the next open posting slot in the creator's local time.
 * Slots are the evening, morning and lunch windows that short-form fitness
 * content tends to do best in. Each day the evening slot is preferred.
 */

const SLOTS: [number, number][] = [
  [18, 0],
  [7, 30],
  [12, 0],
];
const MIN_LEAD_MS = 30 * 60_000;

/** tzOffset is Date.getTimezoneOffset() from the browser (minutes, UTC − local). */
function atLocal(base: Date, dayOffset: number, h: number, m: number, tzOffset: number): Date {
  const local = new Date(base.getTime() - tzOffset * 60_000);
  local.setUTCDate(local.getUTCDate() + dayOffset);
  local.setUTCHours(h, m, 0, 0);
  return new Date(local.getTime() + tzOffset * 60_000);
}

export function bestTime(taken: string[], tzOffset: number, now = new Date()): Date {
  const busy = new Set(taken.map((t) => new Date(t).getTime()));
  for (let day = 0; day < 14; day++) {
    for (const [h, m] of SLOTS) {
      const c = atLocal(now, day, h, m, tzOffset);
      if (c.getTime() - now.getTime() >= MIN_LEAD_MS && !busy.has(c.getTime())) return c;
    }
  }
  return new Date(now.getTime() + 60 * 60_000);
}

/** Local-time date for seeding demo posts: `day` days from now at h:m. */
export function localAt(dayOffset: number, h: number, m: number, tzOffset: number, now = new Date()): Date {
  return atLocal(now, dayOffset, h, m, tzOffset);
}
