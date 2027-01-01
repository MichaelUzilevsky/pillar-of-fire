export type Freshness = 'fresh' | 'old' | 'unknown';

const HOUR = 3_600_000;

/** Weather and warnings: amber after 6 hours, not to be relied on after a day. */
export function freshness(fetched: number | null, now: number): Freshness {
  if (fetched === null || now - fetched > 24 * HOUR) return 'unknown';
  return now - fetched > 6 * HOUR ? 'old' : 'fresh';
}
