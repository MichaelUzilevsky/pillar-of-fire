import { climbAndDescent, smoothHeights, type Profile } from './elevation';
import { lineLength } from './geo';
import type { TrackPoint } from './gpx';
import { movingMinutes, walkingMinutes, type Walker } from './walktime';

export type Summary = {
  metres: number;
  movingMin: number;
  pausedMin: number;
  /** Null when the route wasn't finished or had no heights, so there is nothing to compare with. */
  predictedMin: number | null;
  climbDem: number | null;
  climbGps: number | null;
  /** Battery percent used per hour, measured. Null under half an hour or when charging. */
  batteryPerHour: number | null;
};

const MIN_RATE_MINUTES = 30;

/** Battery percent per hour, from two levels 0 to 1. Null under half an hour, when charging or unknown. */
export function batteryRate(start: number | null, end: number | null, minutes: number): number | null {
  if (start === null || end === null || start <= end || minutes < MIN_RATE_MINUTES) return null;
  return ((start - end) * 100) / (minutes / 60);
}

export function summarize(track: TrackPoint[], opts: {
  profile: Profile | null; completed: boolean; walker: Walker; totalMin: number;
  batteryStart: number | null; batteryEnd: number | null;
}): Summary {
  const heights = track.flatMap((p) => (p.ele === undefined ? [] : [p.ele]));
  const movingMin = movingMinutes(track);
  const { profile, completed } = opts;
  return {
    metres: lineLength(track.map((p) => p.point)),
    movingMin,
    pausedMin: Math.max(0, opts.totalMin - movingMin),
    predictedMin: profile && completed ? walkingMinutes(profile, opts.walker) : null,
    climbDem: profile && completed ? climbAndDescent(smoothHeights(profile.height)).climb : null,
    // GPS heights are far noisier than its positions, so they get a wider smoothing and threshold.
    climbGps: heights.length > 1 ? climbAndDescent(smoothHeights(heights, 5), 10).climb : null,
    batteryPerHour: batteryRate(opts.batteryStart, opts.batteryEnd, opts.totalMin),
  };
}
