import { climbAndDescent, remainingProfile, smoothHeights, type Profile } from './elevation';
import { bearing, cumulative, distance, pointAt, snapToLine, type LngLat } from './geo';
import { walkingMinutes, type Walker } from './walktime';

export type Fix = { point: LngLat; accuracy: number; time: number };

/** Everything the tracker must remember between GPS fixes. Plain data, so it survives a restart. */
export type NavState = {
  along: number;
  started: boolean;
  offRoute: boolean;
  suspectSince: number | null;
  suspectCount: number;
  lastTime: number;
};

export const NAV_START: NavState = {
  along: 0, started: false, offRoute: false, suspectSince: null, suspectCount: 0, lastTime: 0,
};

export type NavEvent = 'left-route' | 'back-on-route' | 'arrived' | null;
export type NavUpdate = { state: NavState; offset: number; event: NavEvent; usable: boolean };

export const OFF_ROUTE_M = 40;
const BACK_ON_M = 25;
const CONFIRM_MS = 10_000;
const CONFIRM_FIXES = 3;
const MAX_ACCURACY_M = 60;
const ARRIVE_M = 30;
const TRAIL_REACH_M = 40;

/**
 * Follow the route one GPS fix at a time.
 *
 * Progress is searched near the last known place first, so a trail that loops or returns the
 * same way doesn't jump ahead. An alert needs several bad fixes in a row, and a poor GPS signal
 * (common in canyons) widens the limit instead of raising a false alarm.
 */
export function follow(line: LngLat[], cum: number[], prev: NavState, fix: Fix): NavUpdate {
  const total = cum[cum.length - 1];
  if (fix.accuracy > MAX_ACCURACY_M || fix.time <= prev.lastTime) {
    return { state: prev, offset: NaN, event: null, usable: false };
  }
  const whole = snapToLine(line, cum, fix.point)!;
  let snap = whole;
  if (prev.started) {
    const seconds = Math.min(600, (fix.time - prev.lastTime) / 1000);
    const reach = 60 + seconds * 2.5;
    const close = (s: typeof snap | null) => s && s.offset <= Math.max(OFF_ROUTE_M, whole.offset + 15);
    const near = snapToLine(line, cum, fix.point, prev.along - reach, prev.along + reach);
    if (near && close(near)) {
      snap = near;
      // Where the trail returns the same way, both directions fit equally well: assume forward.
      const ahead = snapToLine(line, cum, fix.point, prev.along - 5, prev.along + reach);
      if (ahead && ahead.offset <= near.offset + 15) snap = ahead;
    }
  } else {
    // At the start, prefer the beginning of a loop over its end.
    const near = snapToLine(line, cum, fix.point, 0, Math.min(500, total / 3));
    if (near && near.offset <= Math.max(OFF_ROUTE_M, whole.offset + 15)) snap = near;
  }

  const limit = Math.max(OFF_ROUTE_M, fix.accuracy * 1.5);
  const state: NavState = { ...prev, lastTime: fix.time };
  let event: NavEvent = null;

  if (snap.offset > limit) {
    state.suspectSince = prev.suspectSince ?? fix.time;
    state.suspectCount = prev.suspectCount + 1;
    const confirmed = state.suspectCount >= CONFIRM_FIXES && fix.time - state.suspectSince >= CONFIRM_MS;
    if (!prev.offRoute && confirmed) {
      state.offRoute = true;
      event = 'left-route';
    }
  } else {
    state.suspectSince = null;
    state.suspectCount = 0;
    if (prev.offRoute) {
      if (snap.offset <= Math.max(BACK_ON_M, fix.accuracy)) {
        state.offRoute = false;
        state.along = snap.along;
        event = 'back-on-route';
      }
    } else {
      const wasThere = prev.started && prev.along >= total - ARRIVE_M;
      state.along = snap.along;
      state.started = true;
      if (!wasThere && state.along >= total - ARRIVE_M) event = 'arrived';
    }
  }
  return { state, offset: snap.offset, event, usable: true };
}

export type Remaining = { metres: number; climb: number; minutes: number };

export function remaining(profile: Profile, along: number, walker: Walker): Remaining {
  const rest = remainingProfile(profile, along);
  return {
    metres: Math.max(0, profile.at[profile.at.length - 1] - along),
    climb: climbAndDescent(smoothHeights(rest.height)).climb,
    minutes: walkingMinutes(rest, walker),
  };
}

/** The straight-line way back to the nearest point of the route. */
export function wayBack(line: LngLat[], point: LngLat): { to: LngLat; metres: number; bearing: number } {
  const cum = cumulative(line);
  const snap = snapToLine(line, cum, point)!;
  const to = pointAt(line, cum, snap.along);
  return { to, metres: snap.offset, bearing: bearing(point, to) };
}

/** The router starts at the nearest trail, which can be far from the walker: then there is no trail under their feet. */
export function reachesPosition(from: LngLat, routed: LngLat[]): boolean {
  return routed.length > 0 && distance(from, routed[0]) <= TRAIL_REACH_M;
}
