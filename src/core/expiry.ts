import { addDays } from './weather';

const DAY_MS = 86_400_000;

/** True when the app stops opening before the last evening of the trek. */
export function endsAfter(expiry: number | null, startDate: string, days: number): boolean {
  if (expiry === null) return false;
  const [y, m, d] = addDays(startDate, Math.max(1, days) - 1).split('-').map(Number);
  return new Date(y, m - 1, d, 23, 59).getTime() > expiry;
}

/** A day before expiry, or null when that moment has passed. */
export function reminderTime(expiry: number, now: number): number | null {
  const at = expiry - DAY_MS;
  return at > now ? at : null;
}
