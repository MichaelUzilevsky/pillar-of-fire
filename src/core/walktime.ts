import { distance } from './geo';
import type { TrackPoint } from './gpx';
import { climbAndDescent, smoothHeights, type Profile } from './elevation';

export type Walker = {
  /** Your speed on flat ground, km/h. */
  flatSpeed: number;
  /** Pack weight, kg. */
  packKg: number;
  /** Learned from your recorded hikes. 1.1 means you take 10% longer than the formula. */
  factor: number;
};

export const DEFAULT_WALKER: Walker = { flatSpeed: 4, packKg: 8, factor: 1 };

/**
 * Walking time in minutes, without breaks, using the DIN 33466 hiking rule: 4 km/h on the flat,
 * 300 m/h up, 500 m/h down. The larger of the flat and vertical times counts fully and the
 * smaller one by half. Your own flat speed scales the whole rule.
 */
export function walkingMinutes(p: Profile, w: Walker = DEFAULT_WALKER): number {
  if (p.at.length < 2) return 0;
  const pace = w.flatSpeed / DEFAULT_WALKER.flatSpeed;
  // Our own assumption: 1% slower for each kg above 8.
  const pack = 1 + Math.max(0, w.packKg - 8) * 0.01;
  const h = smoothHeights(p.height);
  let hours = 0;
  let from = 0;
  for (let i = 1; i < h.length; i++) {
    // About 1 km at a time, so a climb and a later descent don't cancel out.
    if (p.at[i] - p.at[from] < 1000 && i < h.length - 1) continue;
    const { climb, descent } = climbAndDescent(h.slice(from, i + 1));
    const flat = (p.at[i] - p.at[from]) / 4000;
    const vertical = climb / 300 + descent / 500;
    hours += Math.max(flat, vertical) + Math.min(flat, vertical) / 2;
    from = i;
  }
  return ((hours * 60) / pace) * pack * w.factor;
}

/** Learn from a finished hike. Moves a third of the way each time, so one odd day can't skew it. */
export function learnFactor(w: Walker, actualMovingMinutes: number, p: Profile): number {
  const expected = walkingMinutes(p, { ...w, factor: 1 });
  if (expected < 30 || actualMovingMinutes <= 0) return w.factor;
  const seen = Math.min(2.5, Math.max(0.5, actualMovingMinutes / expected));
  return w.factor + (seen - w.factor) / 3;
}

/** Minutes spent actually walking in a recorded track: stops and GPS gaps don't count. */
export function movingMinutes(track: TrackPoint[]): number {
  let ms = 0;
  for (let i = 1; i < track.length; i++) {
    const dt = (track[i].time ?? 0) - (track[i - 1].time ?? 0);
    if (dt <= 0 || dt > 120_000) continue;
    if (distance(track[i - 1].point, track[i].point) / (dt / 1000) >= 0.3) ms += dt;
  }
  return ms / 60_000;
}
