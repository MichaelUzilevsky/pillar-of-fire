import { describe, expect, it } from 'vitest';
import { daylight, daylightMargin } from './daylight';
import { cumulative, type LngLat } from './geo';
import { arrivalState, nextWaypoint, pause, unpause, type Paused } from './hike';

const M = 1 / 111_195;
const north = (m: number): LngLat => [35.5, 31.5 + m * M];
const line = [north(0), north(1000), north(2000), north(3000)];
const cum = cumulative(line);
const points = [north(0), north(1000), north(3000)];

describe('next waypoint', () => {
  it('names the next point ahead and how far it is along the route', () => {
    const next = nextWaypoint(line, cum, points, 400)!;
    expect([next.number, next.of, Math.round(next.metres)]).toEqual([2, 3, 600]);
  });

  it('moves on once a point is reached', () => {
    expect(nextWaypoint(line, cum, points, 990)!.number).toBe(3);
  });

  it('has nothing left at the end', () => {
    expect(nextWaypoint(line, cum, points, 3000)).toBeNull();
  });

  it('keeps the order on an out-and-back route', () => {
    const there = [north(0), north(1000), north(0)];
    const next = nextWaypoint(there, cumulative(there), [north(0), north(1000), north(0)], 1200)!;
    expect([next.number, Math.round(next.metres)]).toEqual([3, 800]);
  });
});

describe('pause', () => {
  it('adds up the time paused', () => {
    const once = unpause(pause<Paused>({}, 1000), 4000);
    expect(once).toEqual({ pausedAt: undefined, pausedMs: 3000 });
    expect(unpause(pause(once, 10_000), 12_000).pausedMs).toBe(5000);
  });

  it('keeps the first moment when paused twice, and does nothing when not paused', () => {
    expect(pause(pause<Paused>({}, 1000), 2000).pausedAt).toBe(1000);
    expect(unpause({ pausedMs: 7 }, 2000)).toEqual({ pausedMs: 7 });
  });
});

describe('arrival against sunset', () => {
  it('separates enough light, tight and after dark', () => {
    expect([60, 45, 20, 0, -5].map((m) => arrivalState(m, 45))).toEqual(['ok', 'ok', 'tight', 'tight', 'dark']);
    expect(arrivalState(null, 45)).toBeNull();
  });
});

describe('daylight late at night', () => {
  it('judges by the sunset of the same day, not the next one', () => {
    const lateEvening = new Date(2027, 0, 1, 23, 40);
    expect(daylight(lateEvening, north(0)).sunset.getDate()).toBe(1);
    expect(daylightMargin(lateEvening, 134, north(0))).toBeLessThan(0);
  });
});
