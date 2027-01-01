import { addDays } from './weather';

const DAY_MS = 86_400_000;

/** True when the app stops opening before the day after the trek ends, the margin for a late finish. */
export function endsAfter(expiry: number | null, startDate: string, days: number): boolean {
  if (expiry === null) return false;
  const [y, m, d] = addDays(startDate, Math.max(1, days)).split('-').map(Number);
  return new Date(y, m - 1, d, 23, 59).getTime() > expiry;
}

/** Reminders two days and half a day before expiry: those still ahead, earliest first. */
export function reminderTimes(expiry: number, now: number): { hours: 48 | 12; at: number }[] {
  return ([48, 12] as const).map((hours) => ({ hours, at: expiry - (hours * DAY_MS) / 24 })).filter((r) => r.at > now);
}
