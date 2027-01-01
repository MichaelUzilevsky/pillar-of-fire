import { snapToLine, type LngLat } from './geo';

/** A waypoint this close ahead counts as reached. */
const REACHED_M = 20;

export type NextPoint = { number: number; of: number; metres: number };

/** The first waypoint still ahead, measured along the route. Null once the last one is reached. */
export function nextWaypoint(line: LngLat[], cum: number[], points: LngLat[], along: number): NextPoint | null {
  let from = 0;
  for (let i = 0; i < points.length; i++) {
    // Searched onwards from the one before, so a route that returns the same way stays in order.
    const snap = snapToLine(line, cum, points[i], from);
    if (!snap) break;
    from = snap.along;
    if (from > along + REACHED_M) return { number: i + 1, of: points.length, metres: from - along };
  }
  return null;
}

export type Paused = { pausedAt?: number; pausedMs?: number };

export const pause = <T extends Paused>(session: T, now: number): T =>
  ({ ...session, pausedAt: session.pausedAt ?? now });

export function unpause<T extends Paused>(session: T, now: number): T {
  if (session.pausedAt === undefined) return session;
  return { ...session, pausedAt: undefined, pausedMs: (session.pausedMs ?? 0) + now - session.pausedAt };
}

export type Arrival = 'ok' | 'tight' | 'dark';

/** `margin` is minutes of daylight left on arrival; `buffer` is how many you want. */
export const arrivalState = (margin: number | null, buffer: number): Arrival | null =>
  (margin === null ? null : margin >= buffer ? 'ok' : margin >= 0 ? 'tight' : 'dark');
